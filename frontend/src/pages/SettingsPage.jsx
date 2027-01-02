import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, FileText, Fingerprint, LockKeyhole, ShieldAlert, SlidersHorizontal } from "lucide-react";
import SidebarLayout from "../components/SidebarLayout.jsx";

const flags = [
  ["Statement import", import.meta.env.VITE_REKHA_V2_STATEMENT_IMPORT === "true"],
  ["Financial profile", import.meta.env.VITE_REKHA_V2_FINANCIAL_PROFILE === "true"],
  ["Payment insights", import.meta.env.VITE_REKHA_V2_PAYMENT_INSIGHTS === "true"],
  ["Scam scanner", import.meta.env.VITE_REKHA_V2_MULTIMODAL_SCANNER === "true"],
  ["Recovery centre", import.meta.env.VITE_REKHA_V2_RECOVERY_CENTRE === "true"],
];

export default function SettingsPage() {
  const [lang, setLang] = useState(() => localStorage.getItem("rekha_language") === "hi" ? "hi" : "en");
  const t = lang === "hi";
  const rows = [
    { to:"/statements", icon:LockKeyhole, title:t?"एन्क्रिप्टेड स्टेटमेंट वॉल्ट":"Encrypted statement vault", text:t?"स्टेटमेंट आयात, स्थानीय विश्लेषण और वॉल्ट प्रबंधन":"Statement import, local analytics and vault management" },
    { to:"/scanner", icon:Fingerprint, title:t?"स्कैनर साक्ष्य":"Scanner evidence", text:t?"सहमति से सहेजे गए साक्ष्य देखें और हटाएं":"Review and delete consent-saved evidence" },
    { to:"/recovery", icon:ShieldAlert, title:t?"घटना और रिकवरी रिकॉर्ड":"Incident and recovery records", text:t?"अपने स्थानीय रिकवरी वॉल्ट में घटना रिकॉर्ड प्रबंधित करें":"Manage incident records in your local recovery vault" },
    { to:"/intelligence", icon:SlidersHorizontal, title:t?"सुरक्षा गतिविधि":"Security activity", text:t?"उपलब्ध संदर्भ गतिविधि और जांच खोलें":"Open available contextual activity and investigations" },
  ];
  function changeLang(next) { setLang(next); localStorage.setItem("rekha_language", next); window.dispatchEvent(new CustomEvent("rekha:language", { detail: next })); }
  return <SidebarLayout title={t?"सेटिंग्स और गोपनीयता":"Settings and privacy"} subtitle={t?"भाषा, डिस्प्ले और डेटा प्रबंधन":"Language, display and data controls"} lang={lang}>
    <div className="grid gap-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700"><SlidersHorizontal size={19}/></span><div><h2 className="m-0 text-lg font-bold">{t?"प्राथमिकताएं":"Preferences"}</h2><p className="m-0 text-sm text-slate-500">{t?"यह डिवाइस की प्राथमिकताएं स्थानीय रूप से सहेजता है।":"These device preferences are saved locally."}</p></div></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-semibold">{t?"भाषा":"Language"}<select value={lang} onChange={e=>changeLang(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"><option value="en">English</option><option value="hi">हिन्दी</option></select></label>
          <div className="grid gap-2 text-sm font-semibold">{t?"थीम":"Theme"}<p className="m-0 min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-normal text-slate-600">{t?"ऊपरी बार में सूरज/चंद्रमा बटन से हल्की या गहरी थीम बदलें।":"Use the sun or moon button in the page header to switch light and dark theme."}</p></div>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><LockKeyhole size={19}/></span><div><h2 className="m-0 text-lg font-bold">{t?"डेटा और गोपनीयता":"Data and privacy"}</h2><p className="m-0 text-sm text-slate-500">{t?"संवेदनशील नियंत्रण उस सुविधा के पास रखें जो डेटा को संभालती है।":"Sensitive controls stay beside the feature that handles the data."}</p></div></div><div className="grid gap-2">{rows.map(row=>{const Icon=row.icon;return <Link to={row.to} key={row.to} className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 p-3 no-underline hover:border-teal-300 hover:bg-slate-50"><Icon size={18} className="shrink-0 text-teal-700"/><span className="min-w-0 flex-1"><strong className="block text-sm text-slate-900">{row.title}</strong><small className="block text-xs text-slate-500">{row.text}</small></span><ChevronRight size={17} className="shrink-0 text-slate-400"/></Link>;})}</div></section>
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 md:p-6"><div className="flex items-center gap-3"><FileText size={20} className="text-amber-800"/><h2 className="m-0 text-lg font-bold text-amber-950">{t?"सीमाएं और सुविधा स्थिति":"Limitations and feature status"}</h2></div><ul className="mt-3 grid gap-2 pl-5 text-sm text-amber-950"><li>{t?"Lakshman Bank भुगतान केवल सिम्युलेटेड हैं।":"Lakshman Bank payments are simulated."}</li><li>{t?"प्रयोगात्मक Phase 4B मॉडल भुगतान जांच में उपयोग नहीं होते।":"Experimental Phase 4B models do not contribute to payment review."}</li><li>{t?"ऑडियो ट्रांसक्रिप्शन उपलब्ध नहीं है।":"Audio transcription is not available."}</li><li>{t?"लोकल बैकएंड डेटाबेस-at-rest एन्क्रिप्शन के बिना है; वास्तविक ग्राहक डेटा के लिए इसे तैनाती से पहले ठीक करना होगा।":"The local backend database lacks encryption at rest; resolve this before deploying with real customer data."}</li></ul><div className="mt-4 grid gap-2 sm:grid-cols-2">{flags.map(([label,enabled])=><div key={label} className="flex items-center justify-between rounded-lg border border-amber-200 bg-white/70 px-3 py-2 text-xs"><span>{label}</span><strong>{enabled?(t?"चालू":"Enabled"):(t?"बंद":"Disabled")}</strong></div>)}</div></section>
    </div>
  </SidebarLayout>;
}
