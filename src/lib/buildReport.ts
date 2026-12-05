import { toDataUrl } from "./binary";
import type { ReportModel, ReportPerson } from "./report";
import { readCompany, readTeam } from "./seed";
import { sortTeam } from "./profile";
import type { Client, Fair, OrderLine, ReportVariant } from "./types";

export async function buildReportModel(fair: Fair, client: Client, orders: OrderLine[], variant: ReportVariant): Promise<ReportModel> {
  const [team, company] = await Promise.all([readTeam(), readCompany()]);
  const ordered = sortTeam(team);
  const people: ReportPerson[] = await Promise.all(ordered.map(async (member) => ({
    id: member.id,
    nameEn: member.nameEn,
    nameAr: member.nameAr,
    nameTr: member.nameTr,
    titleEn: member.titleEn,
    titleAr: member.titleAr,
    titleTr: member.titleTr,
    photoUrl: (await toDataUrl(member.photo)) ?? `${import.meta.env.BASE_URL}team/${member.id}.jpg`,
  })));
  return {
    variant,
    dir: variant === "levent" ? "ltr" : "rtl",
    fair,
    client,
    orders,
    team: people,
    company,
    cardFrontUrl: client.cardFrontPdf ? await toDataUrl(client.cardFrontPdf) : client.cardFront ? await toDataUrl(client.cardFront) : null,
    cardBackUrl: client.cardBackPdf ? await toDataUrl(client.cardBackPdf) : client.cardBack ? await toDataUrl(client.cardBack) : null,
    createdAt: Date.now(),
  };
}
