import type { Settings, Template } from "./types";

// Placeholders: {firstName} {lastName} {product} {sender} {offer}
export const DEFAULT_TEMPLATES: Record<string, Template> = {
  birthday: {
    label: "Birthday greeting", purpose: "birthday",
    de: { subject: "Alles Gute zum Geburtstag!", body: "Guten Tag {firstName} {lastName},\n\nzu Ihrem Geburtstag wünsche ich Ihnen alles Gute, viel Gesundheit und einen wunderschönen Tag.\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Happy birthday!", body: "Hello {firstName},\n\nHappy birthday! I wish you good health and a wonderful day.\n\nKind regards\n{sender}" },
  },
  birthdayGift: {
    label: "Birthday greeting with a gift", purpose: "birthday",
    de: { subject: "Alles Gute zum Geburtstag!", body: "Guten Tag {firstName} {lastName},\n\nzu Ihrem Geburtstag wünsche ich Ihnen alles Gute, viel Gesundheit und einen wunderschönen Tag.\n\nAls kleines Geburtstagsgeschenk biete ich Ihnen einen kostenlosen Check an: Ich sehe mir Ihre Versicherungen sowie Ihre Strom- und Gaskosten an und zeige Ihnen, wo Sie besser abgesichert sein oder sparen können. Ganz unverbindlich.\n\n{offer}\n\nMelden Sie sich einfach, wenn Sie Interesse haben.\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Happy birthday!", body: "Hello {firstName},\n\nHappy birthday! I wish you good health and a wonderful day.\n\nAs a small birthday gift, I would like to offer you a free check: I will look at your insurance and your electricity and gas costs and show you where you could be better covered or save. With no obligation.\n\n{offer}\n\nJust let me know if you are interested.\n\nKind regards\n{sender}" },
  },
  christmas: {
    label: "Christmas greeting", purpose: "holiday",
    de: { subject: "Frohe Weihnachten", body: "Guten Tag {firstName} {lastName},\n\nich wünsche Ihnen und Ihrer Familie frohe Weihnachten, erholsame Feiertage und einen guten Rutsch ins neue Jahr. Vielen Dank für Ihr Vertrauen.\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Merry Christmas", body: "Hello {firstName},\n\nI wish you and your family a merry Christmas, restful holidays and a happy New Year. Thank you for your trust.\n\nKind regards\n{sender}" },
  },
  newyear: {
    label: "New Year greeting", purpose: "holiday",
    de: { subject: "Ein gutes neues Jahr", body: "Guten Tag {firstName} {lastName},\n\nich wünsche Ihnen ein gesundes und erfolgreiches neues Jahr.\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Happy New Year", body: "Hello {firstName},\n\nI wish you a healthy and successful New Year.\n\nKind regards\n{sender}" },
  },
  easter: {
    label: "Easter greeting", purpose: "holiday",
    de: { subject: "Frohe Ostern", body: "Guten Tag {firstName} {lastName},\n\nich wünsche Ihnen und Ihrer Familie frohe Ostern und erholsame Feiertage.\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Happy Easter", body: "Hello {firstName},\n\nI wish you and your family a happy Easter.\n\nKind regards\n{sender}" },
  },
  offer: {
    label: "Product offer", purpose: "marketing",
    de: { subject: "Ein Gedanke zu Ihrer Absicherung", body: "Guten Tag {firstName} {lastName},\n\nbei der Durchsicht Ihrer Unterlagen ist mir aufgefallen, dass Sie noch keine {product} bei uns haben. Gerne zeige ich Ihnen in einem kurzen, kostenlosen Gespräch, ob das für Ihre Situation sinnvoll ist.\n\nPasst Ihnen ein Termin in den nächsten zwei Wochen?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "A thought on your cover", body: "Hello {firstName},\n\nWhile reviewing your file I noticed you do not yet have {product} with us. I would be happy to show you in a short, free conversation whether it makes sense for your situation.\n\nWould a call in the next two weeks suit you?\n\nKind regards\n{sender}" },
  },
  carQuestion: {
    label: "Car ownership question", purpose: "marketing",
    de: { subject: "Kurze Frage zu Ihrem Fahrzeug", body: "Guten Tag {firstName} {lastName},\n\nich hoffe, es geht Ihnen gut. Eine kurze Frage: Besitzen Sie derzeit ein Auto? Falls ja, vergleiche ich gerne unverbindlich Ihre Kfz-Versicherung für Sie.\n\nEine kurze Antwort genügt.\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "A quick question about your car", body: "Hello {firstName},\n\nI hope you are well. A quick question: do you currently own a car? If so, I would be glad to compare your car insurance for you, with no obligation.\n\nA short reply is all I need.\n\nKind regards\n{sender}" },
  },
  followUp: {
    label: "Follow-up after birthday", purpose: "marketing",
    de: { subject: "Kurz nachgefragt", body: "Guten Tag {firstName} {lastName},\n\nich hoffe, Sie hatten einen schönen Geburtstag. Bei dieser Gelegenheit habe ich mir Ihre Absicherung angesehen: Eine {product} fehlt derzeit noch. Darf ich Ihnen dazu unverbindlich ein paar Informationen geben?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "A quick follow-up", body: "Hello {firstName},\n\nI hope you had a lovely birthday. I took the occasion to look at your cover: you do not yet have {product}. May I send you some information, with no obligation?\n\nKind regards\n{sender}" },
  },
  financing: {
    label: "Home financing (renting today)", purpose: "marketing",
    de: { subject: "Vom Mieten zum Eigenheim?", body: "Guten Tag {firstName} {lastName},\n\ndenken Sie darüber nach, eine Wohnung oder ein Haus zu kaufen oder zu bauen? Gerne hole ich unverbindlich Finanzierungsangebote mehrerer Banken für Sie ein und erkläre Ihnen die Unterschiede.\n\nDie konkreten Konditionen hängen von Ihrer persönlichen Situation ab und werden von der jeweiligen Bank nach ihrer Prüfung festgelegt.\n\nHaben Sie Interesse an einem kurzen Gespräch?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "From renting to your own home?", body: "Hello {firstName},\n\nAre you thinking about buying or building a home? I would be glad to collect financing offers from several banks for you, with no obligation, and explain the differences.\n\nThe actual terms depend on your personal situation and are set by the bank after its own check.\n\nWould a short conversation interest you?\n\nKind regards\n{sender}" },
  },
  refinancing: {
    label: "Home financing (existing loan)", purpose: "marketing",
    de: { subject: "Ihre laufende Finanzierung im Vergleich", body: "Guten Tag {firstName} {lastName},\n\nSie haben eine laufende Immobilienfinanzierung. Es kann sinnvoll sein, die Konditionen von Zeit zu Zeit vergleichen zu lassen. Gerne prüfe ich unverbindlich, ob eine Umschuldung für Sie in Frage kommt.\n\nOb sich ein Wechsel lohnt, hängt von Ihrem bestehenden Vertrag und Ihrer persönlichen Situation ab; verbindliche Konditionen nennt erst die Bank nach ihrer Prüfung.\n\nDarf ich mich dazu bei Ihnen melden?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Comparing your current home loan", body: "Hello {firstName},\n\nYou have a home loan running. It can be worth having the terms compared from time to time. I would be glad to check, with no obligation, whether refinancing is an option for you.\n\nWhether a switch pays off depends on your existing contract and your personal situation; binding terms come only from the bank after its own check.\n\nMay I get in touch about this?\n\nKind regards\n{sender}" },
  },
  childSavings: {
    label: "Savings plan for a child", purpose: "marketing",
    de: { subject: "Vorsorge für Ihr Kind", body: "Guten Tag {firstName} {lastName},\n\nwer früh beginnt, für ein Kind vorzusorgen, gibt dem Ersparten viel Zeit zu wachsen. Gerne zeige ich Ihnen unverbindlich, welche Möglichkeiten der Kindervorsorge es gibt und was zu Ihrer Familie passt.\n\nHaben Sie Interesse an einem kurzen Gespräch?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Saving for your child", body: "Hello {firstName},\n\nStarting early to save for a child gives the money a long time to grow. I would be glad to show you, with no obligation, which options exist and what suits your family.\n\nWould a short conversation interest you?\n\nKind regards\n{sender}" },
  },
};

// Services besides insurance. The texts promise nothing that depends on the
// customer's contracts; {offer} is replaced by the special offer from Settings, or left out.
Object.assign(DEFAULT_TEMPLATES, {
  serviceConsultation: {
    label: "Service: free consultation", purpose: "marketing",
    de: { subject: "Ein kostenloses Gespräch für Sie", body: "Guten Tag {firstName} {lastName},\n\ngerne nehme ich mir Zeit für Sie: In einem kostenlosen und unverbindlichen Gespräch schauen wir gemeinsam auf Ihre Absicherung, Ihre Vorsorge und Ihre Pläne für die nächsten Jahre.\n\n{offer}\n\nPasst Ihnen ein Termin in den nächsten zwei Wochen, persönlich oder per Video?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "A free consultation for you", body: "Hello {firstName},\n\nI would be glad to take some time for you: in a free, no-obligation conversation we look together at your cover, your provision for the future and your plans for the next years.\n\n{offer}\n\nWould an appointment in the next two weeks suit you, in person or by video?\n\nKind regards\n{sender}" },
  },
  serviceCostCheck: {
    label: "Service: insurance cost check", purpose: "marketing",
    de: { subject: "Zahlen Sie zu viel für Ihre Versicherungen?", body: "Guten Tag {firstName} {lastName},\n\nviele Verträge laufen jahrelang unverändert weiter, obwohl sich Bedarf und Angebote ändern. Gerne prüfe ich kostenlos und unverbindlich alle Ihre Versicherungen, auch die bei anderen Gesellschaften: Wo zahlen Sie doppelt, wo fehlt etwas, wo gibt es günstigere Lösungen?\n\n{offer}\n\nOb und wie viel Sie sparen können, hängt von Ihren Verträgen ab; das zeigt der Vergleich.\n\nDarf ich mich dazu bei Ihnen melden?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Are you paying too much for your insurance?", body: "Hello {firstName},\n\nMany contracts run on unchanged for years, while needs and offers change. I would be glad to check all your insurance contracts, including those with other companies, free of charge and without obligation: where you pay twice, where something is missing, and where cheaper options exist.\n\n{offer}\n\nWhether and how much you can save depends on your contracts; the comparison will show.\n\nMay I get in touch about this?\n\nKind regards\n{sender}" },
  },
  serviceEnergy: {
    label: "Service: electricity and gas comparison", purpose: "marketing",
    de: { subject: "Strom und Gas: Ihr Tarif im Vergleich", body: "Guten Tag {firstName} {lastName},\n\nbei Strom und Gas lohnt sich ein regelmäßiger Vergleich. Gerne vergleiche ich Ihre aktuellen Tarife kostenlos und unverbindlich und zeige Ihnen, ob ein Wechsel für Sie günstiger wäre. Dafür genügt Ihre letzte Jahresabrechnung.\n\n{offer}\n\nSollen wir uns das gemeinsam ansehen?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Electricity and gas: your tariff compared", body: "Hello {firstName},\n\nComparing electricity and gas tariffs regularly is worth it. I would be glad to compare your current tariffs free of charge and without obligation and show you whether switching would be cheaper. Your last annual bill is all I need.\n\n{offer}\n\nShall we look at it together?\n\nKind regards\n{sender}" },
  },
  serviceInvestment: {
    label: "Service: investment advice", purpose: "marketing",
    de: { subject: "Ihr Geld für Sie arbeiten lassen", body: "Guten Tag {firstName} {lastName},\n\nauf dem Sparbuch verliert Geld durch die Inflation oft an Wert. Gerne zeige ich Ihnen in einem kostenlosen Gespräch, welche Möglichkeiten es gibt, Vermögen Schritt für Schritt aufzubauen, passend zu Ihren Zielen und dazu, wie viel Risiko Sie tragen möchten.\n\n{offer}\n\nGeldanlagen sind mit Risiken verbunden; der Wert kann schwanken. Die Beratung richtet sich nach Ihrer persönlichen Situation.\n\nWann passt es Ihnen?\n\nHerzliche Grüße\n{sender}" },
    en: { subject: "Let your money work for you", body: "Hello {firstName},\n\nIn a savings account, money often loses value to inflation. In a free conversation I would be glad to show you ways to build wealth step by step, matched to your goals and to how much risk you want to take.\n\n{offer}\n\nInvestments carry risks; their value can go down as well as up. The advice is based on your personal situation.\n\nWhen would suit you?\n\nKind regards\n{sender}" },
  },
} satisfies Record<string, Template>);

export const DEFAULT_SETTINGS: Settings = {
  capDays: 30,
  autoLockMin: 15,
  senderName: "Ihr CP Consulting Team",
  followUpAfterBirthday: true,
  birthdayGift: true,
  lastBackup: "",
  checks: {},
  seenBuild: "",
  templates: DEFAULT_TEMPLATES,
};
