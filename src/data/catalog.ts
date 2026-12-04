export type SeedNamed = { en: string; ar: string; tr: string };
export type SeedProduct = {
  category: "fresh" | "frozen";
  en: string;
  ar: string;
  tr: string;
  varieties: SeedNamed[];
  packings: SeedNamed[];
  grades: SeedNamed[];
  sizes: SeedNamed[];
};

const n = (en: string, ar: string, tr = en): SeedNamed => ({ en, ar, tr });
const counts = (nums: string[], suffix = "") =>
  nums.map((x) => n(`${x}${suffix}`, `${x}${suffix}`, `${x}${suffix}`));

const citrusGrades = [
  n("Extra", "إكسترا", "Ekstra"),
  n("Class I", "درجة أولى", "Sınıf I"),
  n("Class II", "درجة ثانية", "Sınıf II"),
];
const basicGrades = [
  n("Extra", "إكسترا", "Ekstra"),
  n("Class I", "درجة أولى", "Sınıf I"),
];
const tradeGrades = [
  n("Premium", "بريميوم", "Premium"),
  n("Standard", "ستاندرد", "Standart"),
];
const citrusPack = [
  n("Carton 15 kg", "كرتونة 15 كجم", "15 kg karton"),
  n("Carton 10 kg", "كرتونة 10 كجم", "10 kg karton"),
  n("Carton 8 kg", "كرتونة 8 كجم", "8 kg karton"),
  n("Open top", "أوبن توب", "Açık kasa"),
];
const iqfPack = [
  n("IQF bag 2.5 kg", "كيس IQF 2.5 كجم", "2.5 kg IQF poşet"),
  n("Bulk carton 10 kg", "كرتون سائب 10 كجم", "10 kg dökme koli"),
];
const citrusCounts = counts(["48", "56", "64", "72", "80", "88", "100", "113"]);

export const starterCatalog: SeedProduct[] = [
  {
    category: "fresh",
    en: "Oranges",
    ar: "برتقال",
    tr: "Portakal",
    varieties: [n("Navel", "نافيل"), n("Valencia", "فالنسيا")],
    packings: citrusPack,
    grades: citrusGrades,
    sizes: citrusCounts,
  },
  {
    category: "fresh",
    en: "Mandarins",
    ar: "يوسفي",
    tr: "Mandalina",
    varieties: [n("Murcott", "موركوت"), n("Fremont", "فريمونت")],
    packings: citrusPack,
    grades: citrusGrades,
    sizes: citrusCounts,
  },
  {
    category: "fresh",
    en: "Lemons",
    ar: "ليمون",
    tr: "Limon",
    varieties: [n("Eureka", "يوريكا"), n("Adalia", "أداليا")],
    packings: citrusPack.slice(0, 3),
    grades: citrusGrades,
    sizes: counts(["60", "75", "90", "100", "120", "140"]),
  },
  {
    category: "fresh",
    en: "Pomegranate",
    ar: "رمان",
    tr: "Nar",
    varieties: [n("Wonderful", "وندرفل")],
    packings: [
      n("Carton 5 kg", "كرتونة 5 كجم", "5 kg karton"),
      n("Carton 8 kg", "كرتونة 8 كجم", "8 kg karton"),
      n("Carton 10 kg", "كرتونة 10 كجم", "10 kg karton"),
    ],
    grades: citrusGrades,
    sizes: counts(["6", "7", "8", "9", "10", "12"], " count"),
  },
  {
    category: "fresh",
    en: "Mango",
    ar: "مانجو",
    tr: "Mango",
    varieties: [n("Keitt", "كيت"), n("Kent", "كنت"), n("Naomi", "نعومي"), n("Zebda", "زبدة")],
    packings: [n("Carton 4 kg", "كرتونة 4 كجم", "4 kg karton"), n("Carton 5 kg", "كرتونة 5 كجم", "5 kg karton")],
    grades: basicGrades,
    sizes: counts(["6", "7", "8", "9", "10", "12"], " count"),
  },
  {
    category: "fresh",
    en: "Grapes",
    ar: "عنب",
    tr: "Üzüm",
    varieties: [
      n("Flame Seedless", "فليم بدون بذر"),
      n("Superior Seedless", "سوبيريور بدون بذر"),
      n("Crimson Seedless", "كريمزون بدون بذر"),
      n("Thompson Seedless", "طومسون بدون بذر"),
    ],
    packings: [
      n("Carton 4.5 kg", "كرتونة 4.5 كجم", "4.5 kg karton"),
      n("Carton 5 kg", "كرتونة 5 كجم", "5 kg karton"),
      n("Punnet 500 g", "علبة 500 جم", "500 g kase"),
    ],
    grades: basicGrades,
    sizes: [n("Standard bunch", "عنقود قياسي", "Standart salkım"), n("Large bunch", "عنقود كبير", "Büyük salkım")],
  },
  {
    category: "fresh",
    en: "Strawberries",
    ar: "فراولة",
    tr: "Çilek",
    varieties: [n("Festival", "فستيفال"), n("Fortuna", "فورتونا")],
    packings: [n("Punnet 250 g", "علبة 250 جم", "250 g kase"), n("Carton 2 kg", "كرتونة 2 كجم", "2 kg karton")],
    grades: basicGrades,
    sizes: [n("Regular", "عادي", "Standart")],
  },
  {
    category: "fresh",
    en: "Potatoes",
    ar: "بطاطس",
    tr: "Patates",
    varieties: [n("Spunta", "سبونتا"), n("Diamant", "ديامونت"), n("Cara", "كارا")],
    packings: [
      n("Bag 10 kg", "شكارة 10 كجم", "10 kg torba"),
      n("Bag 25 kg", "شكارة 25 كجم", "25 kg torba"),
      n("Jumbo bag", "شكارة جامبو", "Jumbo çuval"),
    ],
    grades: tradeGrades,
    sizes: [n("28–35 mm", "28–35 مم", "28–35 mm"), n("35–55 mm", "35–55 مم", "35–55 mm"), n("55+ mm", "55+ مم", "55+ mm")],
  },
  {
    category: "fresh",
    en: "Onions",
    ar: "بصل",
    tr: "Soğan",
    varieties: [n("Giza Red", "جيزة أحمر"), n("Yellow", "أصفر", "Sarı"), n("White", "أبيض", "Beyaz")],
    packings: [
      n("Mesh bag 10 kg", "شبك 10 كجم", "10 kg file"),
      n("Mesh bag 25 kg", "شبك 25 كجم", "25 kg file"),
    ],
    grades: tradeGrades,
    sizes: [n("40–60 mm", "40–60 مم", "40–60 mm"), n("60–80 mm", "60–80 مم", "60–80 mm"), n("80+ mm", "80+ مم", "80+ mm")],
  },
  {
    category: "frozen",
    en: "Strawberries",
    ar: "فراولة مجمدة",
    tr: "Dondurulmuş çilek",
    varieties: [n("Festival", "فستيفال")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [
      n("Whole", "كاملة", "Bütün"),
      n("Halves", "أنصاف", "Yarım"),
      n("Dices 10 mm", "مكعبات 10 مم", "10 mm küp"),
    ],
  },
  {
    category: "frozen",
    en: "Mango",
    ar: "مانجو مجمد",
    tr: "Dondurulmuş mango",
    varieties: [n("Keitt", "كيت")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [
      n("Dices 10 mm", "مكعبات 10 مم", "10 mm küp"),
      n("Dices 15 mm", "مكعبات 15 مم", "15 mm küp"),
      n("Chunks", "قطع", "Parça"),
    ],
  },
  {
    category: "frozen",
    en: "Pomegranate arils",
    ar: "حب الرمان",
    tr: "Nar taneleri",
    varieties: [n("Wonderful", "وندرفل")],
    packings: [n("IQF bag 1 kg", "كيس IQF 1 كجم", "1 kg IQF poşet"), ...iqfPack],
    grades: tradeGrades,
    sizes: [n("Arils", "حب", "Tane")],
  },
  {
    category: "frozen",
    en: "Okra",
    ar: "بامية",
    tr: "Bamya",
    varieties: [n("Baladi", "بلدي")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [n("Whole", "كاملة", "Bütün"), n("Cut", "مقطعة", "Kesilmiş")],
  },
  {
    category: "frozen",
    en: "Molokhia",
    ar: "ملوخية",
    tr: "Molohiya",
    varieties: [n("Leaves", "أوراق", "Yaprak")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [n("Chopped", "مفرومة", "Doğranmış"), n("Whole leaves", "أوراق كاملة", "Bütün yaprak")],
  },
  {
    category: "frozen",
    en: "Green beans",
    ar: "فاصوليا خضراء",
    tr: "Taze fasulye",
    varieties: [n("Fine", "رفيعة", "İnce")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [n("Whole", "كاملة", "Bütün"), n("Cut", "مقطعة", "Kesilmiş")],
  },
  {
    category: "frozen",
    en: "Peas",
    ar: "بسلة",
    tr: "Bezelye",
    varieties: [n("Garden", "حدائق", "Bahçe")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [n("Standard", "قياسي", "Standart")],
  },
  {
    category: "frozen",
    en: "Mixed vegetables",
    ar: "خضار مشكل",
    tr: "Karışık sebze",
    varieties: [n("Classic mix", "خلطة كلاسيك", "Klasik karışım")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [n("Standard mix", "خلطة قياسية", "Standart karışım")],
  },
  {
    category: "frozen",
    en: "Artichoke",
    ar: "خرشوف",
    tr: "Enginar",
    varieties: [n("Hearts", "قلوب", "Kalp")],
    packings: iqfPack,
    grades: tradeGrades,
    sizes: [
      n("Hearts", "قلوب", "Kalp"),
      n("Bottoms", "قعور", "Dip"),
      n("Quarters", "أرباع", "Çeyrek"),
      n("Halves", "أنصاف", "Yarım"),
    ],
  },
];
