import * as XLSX from "xlsx";
import type { Client, Fair, OrderLine } from "./types";

export function clientsWorkbook(fair: Fair, clients: Client[], orders: OrderLine[]) {
  const clientRows = clients.map((client) => ({
    Fair: fair.nameEn,
    Name: client.fullName,
    "Job title": client.jobTitle,
    Company: client.company,
    Country: client.country,
    City: client.city,
    Phone: client.phone,
    Mobile: client.mobile,
    WhatsApp: client.whatsapp,
    Emails: client.emails,
    Website: client.website,
    Address: client.address,
    Social: client.social,
    Type: client.clientType,
    Interest: client.interest,
    Notes: client.notes,
    "Follow-up": client.followUpDate,
    Created: new Date(client.createdAt).toISOString(),
  }));
  const byClient = new Map(clients.map((client) => [client.id, client]));
  const orderRows = orders.map((order) => {
    const client = byClient.get(order.clientId);
    return {
      Client: client?.fullName ?? "",
      Company: client?.company ?? "",
      Category: order.snapshot.category,
      "Product EN": order.snapshot.productEn,
      "Product AR": order.snapshot.productAr,
      "Product TR": order.snapshot.productTr,
      Variety: order.snapshot.varietyEn,
      Packing: order.snapshot.packingEn,
      Grade: order.snapshot.gradeEn,
      Sizes: order.snapshot.sizes.map((size) => size.en).join(", "),
      "Size min (mm)": order.sizeMinMm ?? order.snapshot.sizeMinMm ?? "",
      "Size max (mm)": order.sizeMaxMm ?? order.snapshot.sizeMaxMm ?? "",
      Quantity: order.quantity,
      Unit: order.unit,
      Price: order.price,
      Currency: order.currency,
      Incoterm: order.incoterm,
      Port: order.port,
      Period: order.period,
      Notes: order.notes,
    };
  });
  const info = [{
    Fair: fair.nameEn,
    "Fair AR": fair.nameAr,
    From: fair.startDate,
    To: fair.endDate,
    City: fair.cityEn,
    Venue: fair.venueEn,
    Hall: fair.hall,
    Stand: fair.stand,
    Clients: clients.length,
    Orders: orders.length,
  }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(info), "Fair");
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(clientRows), "Clients");
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(orderRows.length ? orderRows : [{ Client: "" }]), "Orders");
  return XLSX.write(book, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
}
