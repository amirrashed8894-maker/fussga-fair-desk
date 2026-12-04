import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { mergeProducts } from "../lib/products";
import { useParams } from "react-router-dom";
import { Button, Field, SelectInput, TextArea, TextInput } from "../components/ui";
import { catalogToCsv, rowsToProducts, tableFromSheet, templateCsv } from "../lib/catalogImport";
import { db, uid } from "../lib/db";
import { downloadBlob } from "../lib/images";
import { useI18n } from "../lib/i18n";
import type { Category, Named, Product } from "../lib/types";

export function CatalogPage() {
  const { fairId = "" } = useParams();
  const { t } = useI18n();
  const storedProducts = useLiveQuery(() => db.products.toArray().catch(() => [] as Product[]), []);
  const products = useMemo(() => mergeProducts(storedProducts), [storedProducts]);
  const [paste, setPaste] = useState("");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [note, setNote] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [draft, setDraft] = useState({ category: "fresh" as Category, en: "", ar: "", tr: "" });


  async function importRows(rows: Record<string, string>[]) {
    const result = rowsToProducts(rows, mode, products ?? []);
    await db.transaction("rw", db.products, async () => {
      if (mode === "replace") await db.products.clear();
      await db.products.bulkPut(result.products);
    });
    setWarnings(result.warnings);
    setNote(`${t.rowsImported}: ${result.products.length}`);
    setPaste("");
  }

  async function onFile(file: File | null) {
    if (!file) return;
    const rows = tableFromSheet(await file.arrayBuffer());
    await importRows(rows);
  }

  async function addProduct() {
    if (!draft.en.trim()) return;
    await db.products.add({
      id: uid(),
      category: draft.category,
      sizeMode: draft.category === "frozen" ? "range" : "list",
      en: draft.en.trim(),
      ar: draft.ar.trim() || draft.en.trim(),
      tr: draft.tr.trim() || draft.en.trim(),
      varieties: [],
      packings: [],
      grades: [],
      sizes: [],
    });
    setDraft({ category: draft.category, en: "", ar: "", tr: "" });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-4xl text-crimson-800">{t.catalogAdmin}</h1>
        <p className="mt-1 text-sm leading-6 text-crimson-900/70">{t.catalogHint}</p>
      </div>

      <section className="space-y-3 rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl">{t.importTitle}</h2>
        <p className="text-xs leading-5 text-crimson-900/60">{t.mergeHelp}</p>
        <TextArea value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={t.pasteHere} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={mode === "merge" ? "primary" : "ghost"} onClick={() => setMode("merge")}>{t.importMerge}</Button>
          <Button type="button" variant={mode === "replace" ? "primary" : "ghost"} onClick={() => setMode("replace")}>{t.importReplace}</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!paste.trim()} onClick={() => void importRows(tableFromSheet(paste))}>{t.importNow}</Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-crimson-900/15 bg-white px-4 text-sm font-semibold">
            {t.chooseFile}
            <input type="file" accept=".csv,.xlsx,.xls,text/csv" className="hidden" onChange={(event) => void onFile(event.target.files?.[0] ?? null)} />
          </label>
          <Button type="button" variant="ghost" onClick={() => downloadBlob(new Blob([templateCsv()], { type: "text/csv;charset=utf-8" }), "fussga-catalog-template.csv")}>{t.downloadTemplate}</Button>
          <Button type="button" variant="ghost" onClick={() => downloadBlob(new Blob([catalogToCsv(products)], { type: "text/csv;charset=utf-8" }), "fussga-catalog.csv")}>{t.downloadCatalog}</Button>
        </div>
        {note && <p className="text-sm font-semibold text-crimson-800">{note}</p>}
        {warnings.length > 0 && (
          <ul className="list-disc ps-5 text-xs text-crimson-900/70">
            {warnings.slice(0, 8).map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        )}
      </section>

      <section className="grid gap-3 rounded-3xl bg-white p-4 sm:grid-cols-2">
        <h2 className="font-serif text-2xl sm:col-span-2">{t.addProduct}</h2>
        <Field label={t.category}>
          <SelectInput value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as Category })}>
            <option value="fresh">{t.fresh}</option>
            <option value="frozen">{t.frozen}</option>
          </SelectInput>
        </Field>
        <Field label={t.productEn}><TextInput value={draft.en} onChange={(event) => setDraft({ ...draft, en: event.target.value })} /></Field>
        <Field label={t.productAr}><TextInput value={draft.ar} onChange={(event) => setDraft({ ...draft, ar: event.target.value })} /></Field>
        <Field label={t.productTr}><TextInput value={draft.tr} onChange={(event) => setDraft({ ...draft, tr: event.target.value })} /></Field>
        <Button type="button" onClick={() => void addProduct()}>{t.add}</Button>
      </section>

      {(["fresh", "frozen"] as const).map((category) => (
        <section key={category} className="space-y-3">
          <h2 className="font-serif text-3xl text-crimson-800">{category === "fresh" ? t.freshProduce : t.frozenProduce}</h2>
          {products.filter((product) => product.category === category).length === 0 && <p className="text-sm">{t.noProducts}</p>}
          {products.filter((product) => product.category === category).map((product) => (
            <ProductEditor key={product.id} product={product} />
          ))}
        </section>
      ))}
      <span className="hidden">{fairId}</span>
    </div>
  );
}

function ProductEditor({ product }: { product: Product }) {
  const { t } = useI18n();
  const [item, setItem] = useState(product);
  const [adding, setAdding] = useState<Record<string, { en: string; ar: string; tr: string }>>({});

  async function save(next: Product) {
    setItem(next);
    await db.products.put(next);
  }

  function listEditor(key: "varieties" | "packings" | "grades" | "sizes", label: string) {
    const draft = adding[key] ?? { en: "", ar: "", tr: "" };
    return (
      <div className="rounded-2xl bg-cream p-3">
        <p className="mb-2 text-xs font-semibold">{label}</p>
        <div className="space-y-2">
          {item[key].map((entry) => (
            <div key={entry.id} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1">
              {(["en", "ar", "tr"] as const).map((lang) => (
                <input
                  key={lang}
                  value={entry[lang]}
                  onChange={(event) => {
                    const next = { ...item, [key]: item[key].map((row) => row.id === entry.id ? { ...row, [lang]: event.target.value } : row) };
                    setItem(next);
                  }}
                  onBlur={() => void db.products.put(item)}
                  className="rounded-lg border border-crimson-900/10 px-2 py-1 text-sm"
                />
              ))}
              <button type="button" className="text-xs font-semibold text-crimson-700" onClick={() => void save({ ...item, [key]: item[key].filter((row) => row.id !== entry.id) })}>×</button>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-[1fr_1fr_1fr_auto] gap-1">
          {(["en", "ar", "tr"] as const).map((lang) => (
            <input
              key={lang}
              value={draft[lang]}
              placeholder={lang}
              onChange={(event) => setAdding({ ...adding, [key]: { ...draft, [lang]: event.target.value } })}
              className="rounded-lg border border-dashed border-crimson-900/20 px-2 py-1 text-sm"
            />
          ))}
          <button
            type="button"
            className="text-xs font-semibold"
            onClick={() => {
              if (!draft.en.trim()) return;
              const named: Named = { id: uid(), en: draft.en.trim(), ar: draft.ar.trim() || draft.en.trim(), tr: draft.tr.trim() || draft.en.trim() };
              setAdding({ ...adding, [key]: { en: "", ar: "", tr: "" } });
              void save({ ...item, [key]: [...item[key], named] });
            }}
          >{t.add}</button>
        </div>
      </div>
    );
  }

  return (
    <article className="space-y-3 rounded-3xl bg-white p-4">
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label={t.nameEn}><TextInput value={item.en} onChange={(event) => setItem({ ...item, en: event.target.value })} onBlur={() => void db.products.put(item)} /></Field>
        <Field label={t.nameAr}><TextInput value={item.ar} onChange={(event) => setItem({ ...item, ar: event.target.value })} onBlur={() => void db.products.put(item)} /></Field>
        <Field label={t.nameTr}><TextInput value={item.tr} onChange={(event) => setItem({ ...item, tr: event.target.value })} onBlur={() => void db.products.put(item)} /></Field>
      </div>
      {listEditor("varieties", t.variety)}
      {listEditor("packings", t.packing)}
      {listEditor("grades", t.grade)}
      <div className="flex items-center gap-3 rounded-2xl bg-cream p-3 text-sm">
        <span className="font-semibold">{t.sizeInputMode}</span>
        <SelectInput
          value={item.sizeMode ?? "list"}
          onChange={(event) => void save({ ...item, sizeMode: event.target.value as "list" | "range" })}
        >
          <option value="list">{t.sizeModeList}</option>
          <option value="range">{t.sizeModeRange}</option>
        </SelectInput>
      </div>
      {listEditor("sizes", t.sizes)}
      {item.retired && <p className="text-xs font-semibold text-crimson-700">{t.retired}</p>}
      <Button type="button" variant="danger" onClick={() => { if (confirm(t.deleteProduct)) void db.products.delete(product.id); }}>{t.deleteProduct}</Button>
    </article>
  );
}
