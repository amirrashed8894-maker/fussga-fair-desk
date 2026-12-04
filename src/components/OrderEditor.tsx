import { useI18n } from "../lib/i18n";
import { officialCatalog } from "../data/catalog";
import { emptySnapshot, type OrderLine, type Product } from "../lib/types";
import { uid } from "../lib/db";
import { Button, Field, SelectInput, TextInput } from "./ui";

const currencies = ["USD", "EUR", "GBP", "EGP", "TRY"];

export function blankLine(fairId: string, clientId: string): OrderLine {
  return {
    id: uid(),
    fairId,
    clientId,
    productId: "",
    varietyId: "",
    packingId: "",
    gradeId: "",
    sizeIds: [],
    quantity: "",
    unit: "",
    price: "",
    currency: "USD",
    incoterm: "FOB",
    port: "",
    period: "",
    notes: "",
    snapshot: emptySnapshot(),
  };
}

export function OrderEditor({
  products,
  lines,
  onChange,
  fairId,
  clientId,
}: {
  products: Product[];
  lines: OrderLine[];
  onChange: (lines: OrderLine[]) => void;
  fairId: string;
  clientId: string;
}) {
  const { t, lang } = useI18n();
  // Retired = old placeholder starter items; still shown if a saved line already uses one.
  const visible = products.filter((product) => !product.retired || lines.some((line) => line.productId === product.id));
  const officialIndex = (product: Product) => {
    const index = officialCatalog.findIndex((spec) => spec.key === product.catalogKey);
    return index === -1 ? officialCatalog.length : index;
  };
  const byOfficial = (a: Product, b: Product) => officialIndex(a) - officialIndex(b);
  const fresh = visible.filter((product) => product.category === "fresh").sort(byOfficial);
  const frozen = visible.filter((product) => product.category === "frozen").sort(byOfficial);

  function update(id: string, patch: Partial<OrderLine>) {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function label(item: { en: string; ar: string; tr: string }) {
    return lang === "ar" ? item.ar || item.en : item.en;
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-2xl text-crimson-800">{t.orders}</h2>
        <Button type="button" variant="gold" onClick={() => onChange([...lines, blankLine(fairId, clientId)])}>{t.addLine}</Button>
      </div>
      {lines.length === 0 && <p className="text-sm text-crimson-900/60">{t.noOrdersYet}</p>}
      {lines.map((line, index) => {
        const product = products.find((item) => item.id === line.productId);
        return (
          <article key={line.id} className="space-y-3 rounded-3xl border border-crimson-900/10 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-crimson-800">{index + 1}</h3>
              <button type="button" className="text-sm font-semibold text-crimson-700" onClick={() => onChange(lines.filter((item) => item.id !== line.id))}>
                {t.deleteLine}
              </button>
            </div>
            <Field label={t.product}>
              <SelectInput
                value={line.productId}
                onChange={(event) => update(line.id, { productId: event.target.value, varietyId: "", packingId: "", gradeId: "", sizeIds: [], sizeMinMm: "", sizeMaxMm: "" })}
              >
                <option value="">{t.select}</option>
                <optgroup label={t.fresh}>
                  {fresh.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
                </optgroup>
                <optgroup label={t.frozen}>
                  {frozen.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
                </optgroup>
              </SelectInput>
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.variety}>
                <SelectInput value={line.varietyId} onChange={(event) => update(line.id, { varietyId: event.target.value })}>
                  <option value="">{t.optional}</option>
                  {product?.varieties.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
                </SelectInput>
              </Field>
              <Field label={t.packing}>
                <SelectInput value={line.packingId} onChange={(event) => update(line.id, { packingId: event.target.value })}>
                  <option value="">{t.optional}</option>
                  {product?.packings.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
                </SelectInput>
              </Field>
              <Field label={t.grade}>
                <SelectInput value={line.gradeId} onChange={(event) => update(line.id, { gradeId: event.target.value })}>
                  <option value="">{t.optional}</option>
                  {product?.grades.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
                </SelectInput>
              </Field>
            </div>
            {product && (product.sizeMode === "range" || line.sizeMinMm || line.sizeMaxMm) ? (
              <Field label={t.sizeRange}>
                <div className="grid grid-cols-2 gap-2" dir="ltr">
                  <TextInput
                    value={line.sizeMinMm ?? ""}
                    onChange={(event) => update(line.id, { sizeMinMm: event.target.value })}
                    inputMode="decimal"
                    placeholder={t.sizeFrom}
                    aria-label={t.sizeFrom}
                  />
                  <TextInput
                    value={line.sizeMaxMm ?? ""}
                    onChange={(event) => update(line.id, { sizeMaxMm: event.target.value })}
                    inputMode="decimal"
                    placeholder={t.sizeTo}
                    aria-label={t.sizeTo}
                  />
                </div>
              </Field>
            ) : null}
            {(!product || product.sizeMode !== "range") && (product?.sizes.length ?? 0) > 0 && (
              <Field label={t.sizes} hint={t.sizeHint}>
                <div className="flex flex-wrap gap-2" dir="ltr">
                  {(product?.sizes ?? []).map((size) => {
                    const on = line.sizeIds.includes(size.id);
                    return (
                      <button
                        key={size.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => update(line.id, { sizeIds: on ? line.sizeIds.filter((id) => id !== size.id) : [...line.sizeIds, size.id] })}
                        className={`min-h-11 min-w-12 rounded-full border px-4 py-1.5 text-base font-semibold ${on ? "border-crimson-800 bg-crimson-800 text-gold-100" : "border-crimson-900/15 bg-cream"}`}
                      >
                        {label(size)}
                      </button>
                    );
                  })}
                </div>
              </Field>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.quantity}>
                <TextInput value={line.quantity} onChange={(event) => update(line.id, { quantity: event.target.value })} inputMode="decimal" />
              </Field>
              <Field label={t.unit}>
                <SelectInput value={line.unit} onChange={(event) => update(line.id, { unit: event.target.value as OrderLine["unit"] })}>
                  <option value="">{t.select}</option>
                  <option value="containers">{t.containers}</option>
                  <option value="pallets">{t.pallets}</option>
                  <option value="cartons">{t.cartons}</option>
                  <option value="tons">{t.tons}</option>
                </SelectInput>
              </Field>
              <Field label={t.price}>
                <TextInput value={line.price} onChange={(event) => update(line.id, { price: event.target.value })} inputMode="decimal" />
              </Field>
              <Field label={t.currency}>
                <SelectInput value={line.currency} onChange={(event) => update(line.id, { currency: event.target.value })}>
                  {currencies.map((currency) => <option key={currency}>{currency}</option>)}
                </SelectInput>
              </Field>
              <Field label={t.incoterm}>
                <SelectInput value={line.incoterm} onChange={(event) => update(line.id, { incoterm: event.target.value as OrderLine["incoterm"] })}>
                  <option value="">—</option>
                  <option>FOB</option>
                  <option>CFR</option>
                  <option>CIF</option>
                </SelectInput>
              </Field>
              <Field label={t.port}>
                <TextInput value={line.port} onChange={(event) => update(line.id, { port: event.target.value })} />
              </Field>
              <Field label={t.period}>
                <TextInput value={line.period} onChange={(event) => update(line.id, { period: event.target.value })} placeholder="Jan–Mar 2027" />
              </Field>
              <Field label={t.lineNotes}>
                <TextInput value={line.notes} onChange={(event) => update(line.id, { notes: event.target.value })} />
              </Field>
            </div>
          </article>
        );
      })}
    </section>
  );
}

export function withSnapshots(lines: OrderLine[], products: Product[]) {
  return lines.filter((line) => line.productId).map((line) => {
    const product = products.find((item) => item.id === line.productId);
    if (!product) return line;
    const variety = product.varieties.find((item) => item.id === line.varietyId);
    const packing = product.packings.find((item) => item.id === line.packingId);
    const grade = product.grades.find((item) => item.id === line.gradeId);
    const sizes = line.sizeIds.map((id) => product.sizes.find((item) => item.id === id)).filter((item) => !!item);
    return {
      ...line,
      snapshot: {
        category: product.category,
        productEn: product.en,
        productAr: product.ar,
        productTr: product.tr,
        varietyEn: variety?.en ?? "",
        varietyAr: variety?.ar ?? "",
        varietyTr: variety?.tr ?? "",
        packingEn: packing?.en ?? "",
        packingAr: packing?.ar ?? "",
        packingTr: packing?.tr ?? "",
        gradeEn: grade?.en ?? "",
        gradeAr: grade?.ar ?? "",
        gradeTr: grade?.tr ?? "",
        sizes: sizes.map((size) => ({ en: size.en, ar: size.ar, tr: size.tr })),
        sizeMinMm: (line.sizeMinMm ?? "").trim(),
        sizeMaxMm: (line.sizeMaxMm ?? "").trim(),
      },
    };
  });
}
