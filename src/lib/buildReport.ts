import { blobToDataUrl } from "./images";
import type { ReportModel, ReportPerson } from "./report";
import { readCompany, readTeam } from "./seed";
import type { Client, Fair, OrderLine, ReportVariant } from "./types";

export async function buildReportModel(fair: Fair, client: Client, orders: OrderLine[], variant: ReportVariant): Promise<ReportModel> {
  const [team, company] = await Promise.all([readTeam(), readCompany()]);
  const people: ReportPerson[] = await Promise.all(team.map(async (member) => ({
    id: member.id,
    nameEn: member.nameEn,
    nameAr: member.nameAr,
    nameTr: member.nameTr,
    titleEn: member.titleEn,
    titleAr: member.titleAr,
    titleTr: member.titleTr,
    photoUrl: member.photo ? await blobToDataUrl(member.photo) : null,
  })));
  return {
    variant,
    dir: variant === "rana" ? "rtl" : "ltr",
    fair,
    client,
    orders,
    team: people,
    company,
    cardFrontUrl: client.cardFront ? await blobToDataUrl(client.cardFront) : null,
    cardBackUrl: client.cardBack ? await blobToDataUrl(client.cardBack) : null,
    createdAt: Date.now(),
  };
}
