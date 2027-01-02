import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { QrCode, ShieldAlert, CheckCircle2, Share2, Clock, Volume2 } from "lucide-react";
import SidebarLayout from "../components/SidebarLayout";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const COPY = {
  en: {
    pageTitle: "Check before you pay",
    pageSub: "Understand financial risk before making a payment.",
    preCheck: "Pre-Payment Check",
    riskResult: "Risk Result",
    emptyResult: "Enter a UPI ID and amount, then check before you pay.",
    callReason: "Someone on a call is telling you to pay.",
    secretReason: "You were asked to keep this payment secret.",
    screenReason: "You were asked to share your screen.",
    scanQr: "Scan QR",
    stopScan: "Close camera",
    payTab: "I am paying / QR",
    collectTab: "Someone asked me to pay",
    upiLabel: "Recipient UPI ID or upi://pay link",
    upiPlaceholder: "name@bank or upi://pay?...",
    amountLabel: "Amount",
    noteLabel: "Note (optional)",
    q1: "Are you on a call being told to pay?",
    q2: "Were you asked to keep it secret?",
    q3: "Were you asked to share your screen?",
    yes: "Yes",
    no: "No",
    pleaseAnswer: "Please answer",
    checkBtn: "Check payment",
    checking: "Checking...",
    dontPay: "Don't pay yet",
    lowRisk: "No configured warning rule matched. This is not a safety guarantee; still confirm who you are paying.",
    dontPayShort: "Don't pay",
    noWarnShort: "No warning signs",
    policeBankTip: "If they claim to be police or a bank: hang up, call 1930.",
    sendWhatsapp: "Send to family on WhatsApp",
    listen: "Listen",
    dontPayGoBack: "Don't pay, go back",
    goBack: "Go back",
    goBackReminder: "Good choice. Do not complete this payment in your UPI app.",
    history: "Recent Checks",
    emptyHistory: "No checks recorded yet.",
    signInHistory: "Sign in to view recent checks.",
    collectWarn: (amt) => `Approving will SEND ₹${amt}. You will not receive money.`,
    msgTitle: "Check a suspicious message",
    msgPlaceholder: "Paste an SMS or WhatsApp message here...",
    msgCheckBtn: "Check message",
    msgChecking: "Checking...",
    ocrBtn: "Upload screenshot (OCR)",
    ocrReading: "Reading screenshot...",
    msgScam: "Warning: This message looks like a scam.",
    msgSafe: "No warning signs found (phrase-based check; may miss reworded scams).",
    paidTitle: "I already paid — What to do now",
    paidSub: "If you already sent money to a suspected scammer, act immediately:",
    getHelp: "Get help",
    hideHelp: "Hide",
    paidStep1: "Call 1930 (National Cybercrime Helpline) immediately.",
    paidStep2: "Report at cybercrime.gov.in within 24 hours.",
    paidStep3: "Contact your bank's fraud desk to freeze the beneficiary.",
    paidStep4: "Save the UPI transaction ID, screenshots, and caller number.",
  },
  hi: {
    pageTitle: "भुगतान से पहले जांचें",
    pageSub: "अपने UPI ऐप में भुगतान करने से पहले जोखिम समझें।",
    preCheck: "भुगतान-पूर्व जांच",
    riskResult: "जोखिम परिणाम",
    emptyResult: "UPI ID और राशि डालें, फिर भुगतान से पहले जांचें।",
    callReason: "कॉल पर कोई आपको पैसे भेजने के लिए कह रहा है।",
    secretReason: "आपको इस भुगतान को गुप्त रखने के लिए कहा गया है।",
    screenReason: "आपको अपनी स्क्रीन शेयर करने के लिए कहा गया है।",
    scanQr: "QR स्कैन करें",
    stopScan: "कैमरा बंद करें",
    payTab: "मैं पैसे भेज रहा हूँ / QR",
    collectTab: "किसी ने पैसे मांगे हैं",
    upiLabel: "UPI ID या upi://pay लिंक",
    upiPlaceholder: "name@bank या upi://pay?...",
    amountLabel: "राशि",
    noteLabel: "नोट (वैकल्पिक)",
    q1: "क्या आप कॉल पर हैं और आपको पैसे भेजने को कहा जा रहा है?",
    q2: "क्या आपको इसे गुप्त रखने को कहा गया है?",
    q3: "क्या आपको अपनी स्क्रीन शेयर करने को कहा गया है?",
    yes: "हाँ",
    no: "नहीं",
    pleaseAnswer: "कृपया जवाब दें",
    checkBtn: "पेमेंट जांचें",
    checking: "जांच हो रही है...",
    dontPay: "अभी भुगतान न करें",
    lowRisk: "कोई निर्धारित चेतावनी नियम लागू नहीं हुआ। यह सुरक्षा की गारंटी नहीं है; फिर भी पुष्टि करें कि आप किसे भुगतान कर रहे हैं।",
    dontPayShort: "भुगतान न करें",
    noWarnShort: "कोई चेतावनी नहीं",
    policeBankTip: "अगर वे पुलिस या बैंक होने का दावा करते हैं: फोन काटें, 1930 पर कॉल करें।",
    sendWhatsapp: "परिवार को WhatsApp पर भेजें",
    listen: "सुनें",
    dontPayGoBack: "भुगतान न करें, वापस जाएं",
    goBack: "वापस जाएं",
    goBackReminder: "अच्छा निर्णय। अपने UPI ऐप में यह भुगतान पूरा न करें।",
    history: "हाल की जांच",
    emptyHistory: "अभी कोई जांच नहीं है।",
    signInHistory: "पिछली जांच देखने के लिए साइन इन करें।",
    collectWarn: (amt) => `मंज़ूरी देने पर ₹${amt} आपके खाते से जाएंगे। आपको पैसे नहीं मिलेंगे।`,
    msgTitle: "संदिग्ध संदेश जांचें",
    msgPlaceholder: "SMS / WhatsApp संदेश यहाँ पेस्ट करें...",
    msgCheckBtn: "संदेश जांचें",
    msgChecking: "जांच हो रही है...",
    ocrBtn: "स्क्रीनशॉट अपलोड (OCR)",
    ocrReading: "स्क्रीनशॉट पढ़ा जा रहा है...",
    msgScam: "चेतावनी: यह संदेश धोखाधड़ी जैसा लगता है।",
    msgSafe: "कोई चेतावनी संकेत नहीं मिला (यह केवल शब्दों की जांच है)।",
    paidTitle: "मैंने भुगतान कर दिया है — अब क्या करें?",
    paidSub: "यदि आपने पहले ही पैसे भेज दिए हैं, तो तुरंत ये कदम उठाएं:",
    getHelp: "मदद देखें",
    hideHelp: "छुपाएं",
    paidStep1: "तुरंत राष्ट्रीय साइबर क्राइम हेल्पलाइन 1930 पर कॉल करें।",
    paidStep2: "24 घंटे के भीतर cybercrime.gov.in पर शिकायत दर्ज करें।",
    paidStep3: "अपने बैंक के फ्रॉड डेस्क से संपर्क कर खाता/लाभार्थी फ्रीज़ कराएं।",
    paidStep4: "UPI ट्रांज़ैक्शन ID, स्क्रीनशॉट और कॉलर नंबर सुरक्षित रखें।",
  },
  bn: {
    pageTitle: "পেমেন্ট করার আগে যাচাই করুন",
    pageSub: "পেমেন্টের আগে আর্থিক ঝুঁকি বুঝুন।",
    preCheck: "প্রি-পেমেন্ট চেক",
    riskResult: "ঝুঁকির ফলাফল",
    emptyResult: "UPI ID এবং পরিমাণ লিখুন, তারপর পেমেন্টের আগে যাচাই করুন।",
    callReason: "কলে কেউ আপনাকে টাকা পাঠাতে বলছে।",
    secretReason: "আপনাকে এই পেমেন্ট গোপন রাখতে বলা হয়েছে।",
    screenReason: "আপনাকে স্ক্রিন শেয়ার করতে বলা হয়েছে।",
    scanQr: "QR স্ক্যান করুন",
    stopScan: "ক্যামেরা বন্ধ করুন",
    payTab: "আমি টাকা পাঠাচ্ছি / QR",
    collectTab: "কেউ টাকা চেয়েছে",
    upiLabel: "UPI ID বা upi://pay লিংক",
    upiPlaceholder: "name@bank বা upi://pay?...",
    amountLabel: "পরিমাণ",
    noteLabel: "নোট (ঐচ্ছিক)",
    q1: "আপনি কি কলে আছেন এবং টাকা পাঠাতে বলা হচ্ছে?",
    q2: "এটি গোপন রাখতে বলা হয়েছে কি?",
    q3: "স্ক্রিন শেয়ার করতে বলা হয়েছে কি?",
    yes: "হ্যাঁ",
    no: "না",
    pleaseAnswer: "অনুগ্রহ করে উত্তর দিন",
    checkBtn: "পেমেন্ট যাচাই করুন",
    checking: "যাচাই হচ্ছে...",
    dontPay: "এখনই পেমেন্ট করবেন না",
    lowRisk: "কোনো সতর্কতার চিহ্ন পাওয়া যায়নি। তবুও নিশ্চিত করুন।",
    dontPayShort: "পেমেন্ট করবেন না",
    noWarnShort: "কোনো সতর্কতা নেই",
    policeBankTip: "পুলিশ বা ব্যাংক বলে দাবি করলে: কল কাটুন, 1930-এ কল করুন।",
    sendWhatsapp: "পরিবারকে WhatsApp-এ পাঠান",
    listen: "শুনুন",
    dontPayGoBack: "পেমেন্ট করবেন না, ফিরে যান",
    goBack: "ফিরে যান",
    goBackReminder: "ভালো সিদ্ধান্ত। আপনার UPI অ্যাপে এই পেমেন্ট করবেন না।",
    history: "সাম্প্রতিক চেক",
    emptyHistory: "এখনও কোনো চেক নেই।",
    signInHistory: "আগের চেক দেখতে সাইন ইন করুন।",
    collectWarn: (amt) => `অনুমোদন দিলে ₹${amt} আপনার অ্যাকাউন্ট থেকে যাবে। আপনি টাকা পাবেন না।`,
    msgTitle: "সন্দেহজনক মেসেজ যাচাই করুন",
    msgPlaceholder: "SMS / WhatsApp মেসেজ এখানে পেস্ট করুন...",
    msgCheckBtn: "মেসেজ যাচাই করুন",
    msgChecking: "যাচাই হচ্ছে...",
    ocrBtn: "স্ক্রিনশট আপলোড (OCR)",
    ocrReading: "স্ক্রিনশট পড়া হচ্ছে...",
    msgScam: "সতর্কতা: এই মেসেজটি প্রতারণা মনে হচ্ছে।",
    msgSafe: "কোনো সতর্কতার চিহ্ন পাওয়া যায়নি।",
    paidTitle: "আমি টাকা পাঠিয়ে দিয়েছি — এখন কী করব?",
    paidSub: "আপনি যদি ইতিমধ্যে টাকা পাঠিয়ে থাকেন, অবিলম্বে এই পদক্ষেপ নিন:",
    getHelp: "সাহায্য নিন",
    hideHelp: "লুকান",
    paidStep1: "অবিলম্বে 1930 (ন্যাশনাল সাইবার ক্রাইম হেল্পলাইন)-এ কল করুন।",
    paidStep2: "24 ঘণ্টার মধ্যে cybercrime.gov.in-এ অভিযোগ করুন।",
    paidStep3: "আপনার ব্যাংকের ফ্রড ডেস্কে যোগাযোগ করুন।",
    paidStep4: "UPI ট্রানজ্যাকশন ID, স্ক্রিনশট ও কলার নম্বর সংরক্ষণ করুন।",
  },
  ta: {
    pageTitle: "பணம் செலுத்தும் முன் சரிபார்க்கவும்",
    pageSub: "கட்டணம் செலுத்தும் முன் நிதி அபாயத்தைப் புரிந்து கொள்ளுங்கள்.",
    preCheck: "கட்டண முன் சரிபார்ப்பு",
    riskResult: "அபாய முடிவு",
    emptyResult: "UPI ID மற்றும் தொகையை உள்ளிட்டு சரிபார்க்கவும்.",
    callReason: "அழைப்பில் யாரோ உங்களைப் பணம் செலுத்தச் சொல்கிறார்கள்.",
    secretReason: "இந்தக் கட்டணத்தை ரகசியமாக வைக்கச் சொன்னார்கள்.",
    screenReason: "உங்கள் திரையைப் பகிரச் சொன்னார்கள்.",
    scanQr: "QR ஸ்கேன் செய்",
    stopScan: "கேமராவை மூடு",
    payTab: "நான் பணம் அனுப்புகிறேன் / QR",
    collectTab: "யாரோ பணம் கேட்டார்கள்",
    upiLabel: "UPI ID அல்லது upi://pay இணைப்பு",
    upiPlaceholder: "name@bank அல்லது upi://pay?...",
    amountLabel: "தொகை",
    noteLabel: "குறிப்பு (விருப்பம்)",
    q1: "நீங்கள் அழைப்பில் இருக்கிறீர்களா மற்றும் பணம் அனுப்பச் சொல்கிறார்களா?",
    q2: "இதை ரகசியமாக வைக்கச் சொன்னார்களா?",
    q3: "திரையைப் பகிரச் சொன்னார்களா?",
    yes: "ஆம்",
    no: "இல்லை",
    pleaseAnswer: "பதிலளிக்கவும்",
    checkBtn: "கட்டணத்தைச் சரிபார்க்கவும்",
    checking: "சரிபார்க்கிறது...",
    dontPay: "இப்போது பணம் செலுத்த வேண்டாம்",
    lowRisk: "எச்சரிக்கை அறிகுறிகள் இல்லை. இருப்பினும் உறுதிப்படுத்தவும்.",
    dontPayShort: "செலுத்த வேண்டாம்",
    noWarnShort: "எச்சரிக்கை இல்லை",
    policeBankTip: "போலீஸ் அல்லது வங்கி என கூறினால்: அழைப்பைத் துண்டிக்கவும், 1930-க்கு அழைக்கவும்.",
    sendWhatsapp: "குடும்பத்திற்கு WhatsApp-ல் அனுப்பவும்",
    listen: "கேளுங்கள்",
    dontPayGoBack: "பணம் செலுத்த வேண்டாம், திரும்பவும்",
    goBack: "திரும்பவும்",
    goBackReminder: "நல்ல முடிவு. உங்கள் UPI செயலியில் இந்தக் கட்டணத்தை முடிக்க வேண்டாம்.",
    history: "சமீபத்திய சரிபார்ப்புகள்",
    emptyHistory: "இதுவரை சரிபார்ப்புகள் இல்லை.",
    signInHistory: "சமீபத்திய சரிபார்ப்புகளைக் காண உள்நுழையவும்.",
    collectWarn: (amt) => `அனுமதித்தால் ₹${amt} உங்கள் கணக்கிலிருந்து செல்லும். உங்களுக்குப் பணம் வராது.`,
    msgTitle: "சந்தேகத்திற்குரிய செய்தியைச் சரிபார்க்கவும்",
    msgPlaceholder: "SMS / WhatsApp செய்தியை இங்கே ஒட்டவும்...",
    msgCheckBtn: "செய்தியைச் சரிபார்க்கவும்",
    msgChecking: "சரிபார்க்கிறது...",
    ocrBtn: "ஸ்கிரீன்ஷாட் பதிவேற்று (OCR)",
    ocrReading: "ஸ்கிரீன்ஷாட்டைப் படிக்கிறது...",
    msgScam: "எச்சரிக்கை: இந்தச் செய்தி மோசடியாகத் தெரிகிறது.",
    msgSafe: "எச்சரிக்கை அறிகுறிகள் இல்லை.",
    paidTitle: "நான் ஏற்கனவே பணம் அனுப்பிவிட்டேன் — இப்போது என்ன செய்வது?",
    paidSub: "நீங்கள் ஏற்கனவே பணம் அனுப்பியிருந்தால் உடனே இவற்றைச் செய்யவும்:",
    getHelp: "உதவி பெறு",
    hideHelp: "மறை",
    paidStep1: "உடனே 1930 (தேசிய சைபர் கிரைம் உதவி எண்) அழைக்கவும்.",
    paidStep2: "24 மணி நேரத்திற்குள் cybercrime.gov.in-ல் புகார் அளிக்கவும்.",
    paidStep3: "உங்கள் வங்கியின் மோசடிப் பிரிவைத் தொடர்பு கொள்ளவும்.",
    paidStep4: "UPI பரிவர்த்தனை ID, ஸ்கிரீன்ஷாட், அழைப்பாளர் எண்ணைப் பாதுகாக்கவும்.",
  },
  te: {
    pageTitle: "చెల్లించే ముందు తనిఖీ చేయండి",
    pageSub: "చెల్లింపు చేసే ముందు ఆర్థిక ప్రమాదాన్ని అర్థం చేసుకోండి.",
    preCheck: "ప్రీ-పేమెంట్ చెక్",
    riskResult: "ప్రమాద ఫలితం",
    emptyResult: "UPI ID మరియు మొత్తం నమోదు చేసి తనిఖీ చేయండి.",
    callReason: "కాల్‌లో ఎవరో మిమ్మల్ని డబ్బు పంపమని చెబుతున్నారు.",
    secretReason: "ఈ చెల్లింపును రహస్యంగా ఉంచమని అడిగారు.",
    screenReason: "మీ స్క్రీన్ షేర్ చేయమని అడిగారు.",
    scanQr: "QR స్కాన్ చేయండి",
    stopScan: "కెమెరా మూసివేయండి",
    payTab: "నేను చెల్లిస్తున్నాను / QR",
    collectTab: "ఎవరో డబ్బు అడిగారు",
    upiLabel: "UPI ID లేదా upi://pay లింక్",
    upiPlaceholder: "name@bank లేదా upi://pay?...",
    amountLabel: "మొత్తం",
    noteLabel: "గమనిక (ఐచ్ఛికం)",
    q1: "మీరు కాల్‌లో ఉండి డబ్బు పంపమని అడుగుతున్నారా?",
    q2: "దీనిని రహస్యంగా ఉంచమని అడిగారా?",
    q3: "స్క్రీన్ షేర్ చేయమని అడిగారా?",
    yes: "అవును",
    no: "కాదు",
    pleaseAnswer: "దయచేసి సమాధానం ఇవ్వండి",
    checkBtn: "చెల్లింపును తనిఖీ చేయండి",
    checking: "తనిఖీ చేస్తోంది...",
    dontPay: "ఇప్పుడు చెల్లించవద్దు",
    lowRisk: "హెచ్చరిక సంకేతాలు కనిపించలేదు. అయినా నిర్ధారించుకోండి.",
    dontPayShort: "చెల్లించవద్దు",
    noWarnShort: "హెచ్చరిక లేదు",
    policeBankTip: "పోలీసు లేదా బ్యాంకు అని చెబితే: కాల్ కట్ చేసి 1930కు కాల్ చేయండి.",
    sendWhatsapp: "కుటుంబానికి WhatsApp చేయండి",
    listen: "వినండి",
    dontPayGoBack: "చెల్లించవద్దు, వెనక్కి వెళ్లండి",
    goBack: "వెనక్కి వెళ్లండి",
    goBackReminder: "మంచి నిర్ణయం. మీ UPI యాప్‌లో ఈ చెల్లింపు చేయవద్దు.",
    history: "ఇటీవలి తనిఖీలు",
    emptyHistory: "ఇంకా తనిఖీలు లేవు.",
    signInHistory: "ఇటీవలి తనిఖీలు చూడటానికి సైన్ ఇన్ చేయండి.",
    collectWarn: (amt) => `ఆమోదిస్తే ₹${amt} మీ ఖాతా నుండి పోతుంది. మీకు డబ్బు రాదు.`,
    msgTitle: "అనుమానాస్పద సందేశాన్ని తనిఖీ చేయండి",
    msgPlaceholder: "SMS / WhatsApp సందేశాన్ని ఇక్కడ పేస్ట్ చేయండి...",
    msgCheckBtn: "సందేశం తనిఖీ చేయండి",
    msgChecking: "తనిఖీ చేస్తోంది...",
    ocrBtn: "స్క్రీన్‌షాట్ అప్‌లోడ్ (OCR)",
    ocrReading: "స్క్రీన్‌షాట్ చదువుతోంది...",
    msgScam: "హెచ్చరిక: ఈ సందేశం మోసంలా కనిపిస్తోంది.",
    msgSafe: "హెచ్చరిక సంకేతాలు కనిపించలేదు.",
    paidTitle: "నేను ఇప్పటికే చెల్లించాను — ఇప్పుడు ఏం చేయాలి?",
    paidSub: "మీరు ఇప్పటికే డబ్బు పంపితే వెంటనే ఈ చర్యలు తీసుకోండి:",
    getHelp: "సహాయం పొందండి",
    hideHelp: "దాచు",
    paidStep1: "వెంటనే 1930 (జాతీయ సైబర్ క్రైమ్ హెల్ప్‌లైన్)కు కాల్ చేయండి.",
    paidStep2: "24 గంటల్లో cybercrime.gov.in లో ఫిర్యాదు చేయండి.",
    paidStep3: "మీ బ్యాంక్ ఫ్రాడ్ డెస్క్‌ను సంప్రదించండి.",
    paidStep4: "UPI ట్రాన్సాక్షన్ ID, స్క్రీన్‌షాట్లు, కాలర్ నంబర్ సేవ్ చేయండి.",
  },
  gu: {
    pageTitle: "ચૂકવણી કરતા પહેલા તપાસો",
    pageSub: "ચૂકવણી કરતા પહેલા નાણાકીય જોખમ સમજો.",
    preCheck: "ચૂકવણી-પૂર્વ તપાસ",
    riskResult: "જોખમ પરિણામ",
    emptyResult: "UPI ID અને રકમ દાખલ કરો, પછી તપાસો.",
    callReason: "કૉલ પર કોઈ તમને પૈસા મોકલવાનું કહી રહ્યું છે.",
    secretReason: "આ ચૂકવણી ગુપ્ત રાખવાનું કહેવામાં આવ્યું છે.",
    screenReason: "તમારી સ્ક્રીન શેર કરવાનું કહેવામાં આવ્યું છે.",
    scanQr: "QR સ્કેન કરો",
    stopScan: "કૅમેરા બંધ કરો",
    payTab: "હું ચૂકવું છું / QR",
    collectTab: "કોઈએ પૈસા માંગ્યા છે",
    upiLabel: "UPI ID અથવા upi://pay લિંક",
    upiPlaceholder: "name@bank અથવા upi://pay?...",
    amountLabel: "રકમ",
    noteLabel: "નોંધ (વૈકલ્પિક)",
    q1: "શું તમે કૉલ પર છો અને પૈસા મોકલવાનું કહેવામાં આવી રહ્યું છે?",
    q2: "શું આ ગુપ્ત રાખવાનું કહેવામાં આવ્યું છે?",
    q3: "શું સ્ક્રીન શેર કરવાનું કહેવામાં આવ્યું છે?",
    yes: "હા",
    no: "ના",
    pleaseAnswer: "કૃપા કરીને જવાબ આપો",
    checkBtn: "ચૂકવણી તપાસો",
    checking: "તપાસ ચાલુ છે...",
    dontPay: "હમણાં ચૂકવણી કરશો નહીં",
    lowRisk: "કોઈ ચેતવણી સંકેત મળ્યા નથી. છતાં ખાતરી કરો.",
    dontPayShort: "ચૂકવણી ન કરો",
    noWarnShort: "કોઈ ચેતવણી નથી",
    policeBankTip: "જો પોલીસ કે બેંક હોવાનો દાવો કરે તો: કૉલ કાપો, 1930 પર કૉલ કરો.",
    sendWhatsapp: "પરિવારને WhatsApp મોકલો",
    listen: "સાંભળો",
    dontPayGoBack: "ચૂકવણી ન કરો, પાછા જાઓ",
    goBack: "પાછા જાઓ",
    goBackReminder: "સારો નિર્ણય. તમારી UPI એપમાં આ ચૂકવણી કરશો નહીં.",
    history: "તાજેતરની તપાસો",
    emptyHistory: "હજી કોઈ તપાસ નથી.",
    signInHistory: "તાજેતરની તપાસો જોવા સાઇન ઇન કરો.",
    collectWarn: (amt) => `મંજૂરી આપશો તો ₹${amt} તમારા ખાતામાંથી જશે. તમને પૈસા મળશે નહીં.`,
    msgTitle: "શંકાસ્પદ સંદેશ તપાસો",
    msgPlaceholder: "SMS / WhatsApp સંદેશ અહીં પેસ્ટ કરો...",
    msgCheckBtn: "સંદેશ તપાસો",
    msgChecking: "તપાસ ચાલુ છે...",
    ocrBtn: "સ્ક્રીનશોટ અપલોડ (OCR)",
    ocrReading: "સ્ક્રીનશોટ વાંચી રહ્યું છે...",
    msgScam: "ચેતવણી: આ સંદેશ છેતરપિંડી જેવો લાગે છે.",
    msgSafe: "કોઈ ચેતવણી સંકેત મળ્યા નથી.",
    paidTitle: "મેં ચૂકવણી કરી દીધી છે — હવે શું કરવું?",
    paidSub: "જો તમે પહેલેથી પૈસા મોકલી દીધા હોય તો તરત આ પગલાં લો:",
    getHelp: "મદદ મેળવો",
    hideHelp: "છુપાવો",
    paidStep1: "તરત 1930 (રાષ્ટ્રીય સાયબર ક્રાઈમ હેલ્પલાઈન) પર કૉલ કરો.",
    paidStep2: "24 કલાકમાં cybercrime.gov.in પર ફરિયાદ કરો.",
    paidStep3: "તમારી બેંકના ફ્રોડ ડેસ્કનો સંપર્ક કરો.",
    paidStep4: "UPI ટ્રાન્ઝેક્શન ID, સ્ક્રીનશોટ અને કૉલર નંબર સાચવો.",
  },
  kn: {
    pageTitle: "ಪಾವತಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ",
    pageSub: "ಪಾವತಿ ಮಾಡುವ ಮೊದಲು ಹಣಕಾಸಿನ ಅಪಾಯವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ.",
    preCheck: "ಪೂರ್ವ-ಪಾವತಿ ಪರಿಶೀಲನೆ",
    riskResult: "ಅಪಾಯದ ಫಲಿತಾಂಶ",
    emptyResult: "UPI ID ಮತ್ತು ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ ಪರಿಶೀಲಿಸಿ.",
    callReason: "ಕರೆಯಲ್ಲಿ ಯಾರೋ ನಿಮಗೆ ಹಣ ಕಳುಹಿಸಲು ಹೇಳುತ್ತಿದ್ದಾರೆ.",
    secretReason: "ಈ ಪಾವತಿಯನ್ನು ರಹಸ್ಯವಾಗಿಡಲು ಹೇಳಲಾಗಿದೆ.",
    screenReason: "ನಿಮ್ಮ ಸ್ಕ್ರೀನ್ ಹಂಚಿಕೊಳ್ಳಲು ಹೇಳಲಾಗಿದೆ.",
    scanQr: "QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
    stopScan: "ಕ್ಯಾಮೆರಾ ಮುಚ್ಚಿ",
    payTab: "ನಾನು ಪಾವತಿಸುತ್ತಿದ್ದೇನೆ / QR",
    collectTab: "ಯಾರೋ ಹಣ ಕೇಳಿದ್ದಾರೆ",
    upiLabel: "UPI ID ಅಥವಾ upi://pay ಲಿಂಕ್",
    upiPlaceholder: "name@bank ಅಥವಾ upi://pay?...",
    amountLabel: "ಮೊತ್ತ",
    noteLabel: "ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
    q1: "ನೀವು ಕರೆಯಲ್ಲಿದ್ದೀರಾ ಮತ್ತು ಹಣ ಕಳುಹಿಸಲು ಹೇಳುತ್ತಿದ್ದಾರೆಯೇ?",
    q2: "ಇದನ್ನು ರಹಸ್ಯವಾಗಿಡಲು ಹೇಳಿದ್ದಾರೆಯೇ?",
    q3: "ಸ್ಕ್ರೀನ್ ಹಂಚಿಕೊಳ್ಳಲು ಹೇಳಿದ್ದಾರೆಯೇ?",
    yes: "ಹೌದು",
    no: "ಇಲ್ಲ",
    pleaseAnswer: "ದಯವಿಟ್ಟು ಉತ್ತರಿಸಿ",
    checkBtn: "ಪಾವತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ",
    checking: "ಪರಿಶೀಲಿಸುತ್ತಿದೆ...",
    dontPay: "ಈಗಲೇ ಪಾವತಿಸಬೇಡಿ",
    lowRisk: "ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಚಿಹ್ನೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ಆದರೂ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
    dontPayShort: "ಪಾವತಿಸಬೇಡಿ",
    noWarnShort: "ಎಚ್ಚರಿಕೆ ಇಲ್ಲ",
    policeBankTip: "ಪೊಲೀಸ್ ಅಥವಾ ಬ್ಯಾಂಕ್ ಎಂದು ಹೇಳಿದರೆ: ಕರೆ ಕಟ್ ಮಾಡಿ, 1930 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.",
    sendWhatsapp: "ಕುಟುಂಬಕ್ಕೆ WhatsApp ಮಾಡಿ",
    listen: "ಕೇಳಿ",
    dontPayGoBack: "ಪಾವತಿಸಬೇಡಿ, ಹಿಂತಿರುಗಿ",
    goBack: "ಹಿಂತಿರುಗಿ",
    goBackReminder: "ಒಳ್ಳೆಯ ನಿರ್ಧಾರ. ನಿಮ್ಮ UPI ಆಪ್‌ನಲ್ಲಿ ಈ ಪಾವತಿಯನ್ನು ಮಾಡಬೇಡಿ.",
    history: "ಇತ್ತೀಚಿನ ಪರಿಶೀಲನೆಗಳು",
    emptyHistory: "ಇನ್ನೂ ಯಾವುದೇ ಪರಿಶೀಲನೆ ಇಲ್ಲ.",
    signInHistory: "ಇತ್ತೀಚಿನ ಪರಿಶೀಲನೆಗಳನ್ನು ನೋಡಲು ಸೈನ್ ಇನ್ ಮಾಡಿ.",
    collectWarn: (amt) => `ಅನುಮೋದಿಸಿದರೆ ₹${amt} ನಿಮ್ಮ ಖಾತೆಯಿಂದ ಹೋಗುತ್ತದೆ. ನಿಮಗೆ ಹಣ ಬರುವುದಿಲ್ಲ.`,
    msgTitle: "ಅನುಮಾನಾಸ್ಪದ ಸಂದೇಶವನ್ನು ಪರಿಶೀಲಿಸಿ",
    msgPlaceholder: "SMS / WhatsApp ಸಂದೇಶವನ್ನು ಇಲ್ಲಿ ಪೇಸ್ಟ್ ಮಾಡಿ...",
    msgCheckBtn: "ಸಂದೇಶ ಪರಿಶೀಲಿಸಿ",
    msgChecking: "ಪರಿಶೀಲಿಸುತ್ತಿದೆ...",
    ocrBtn: "ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಪ್‌ಲೋಡ್ (OCR)",
    ocrReading: "ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಓದುತ್ತಿದೆ...",
    msgScam: "ಎಚ್ಚರಿಕೆ: ಈ ಸಂದೇಶ ವಂಚನೆಯಂತೆ ಕಾಣುತ್ತಿದೆ.",
    msgSafe: "ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಚಿಹ್ನೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",
    paidTitle: "ನಾನು ಈಗಾಗಲೇ ಪಾವತಿಸಿದ್ದೇನೆ — ಈಗ ಏನು ಮಾಡಬೇಕು?",
    paidSub: "ನೀವು ಈಗಾಗಲೇ ಹಣ ಕಳುಹಿಸಿದ್ದರೆ ತಕ್ಷಣ ಈ ಕ್ರಮಗಳನ್ನು ಕೈಗೊಳ್ಳಿ:",
    getHelp: "ಸಹಾಯ ಪಡೆಯಿರಿ",
    hideHelp: "ಮರೆಮಾಡಿ",
    paidStep1: "ತಕ್ಷಣ 1930 (ರಾಷ್ಟ್ರೀಯ ಸೈಬರ್ ಕ್ರೈಮ್ ಸಹಾಯವಾಣಿ)ಗೆ ಕರೆ ಮಾಡಿ.",
    paidStep2: "24 ಗಂಟೆಗಳಲ್ಲಿ cybercrime.gov.in ನಲ್ಲಿ ದೂರು ನೀಡಿ.",
    paidStep3: "ನಿಮ್ಮ ಬ್ಯಾಂಕಿನ ಫ್ರಾಡ್ ಡೆಸ್ಕ್ ಅನ್ನು ಸಂಪರ್ಕಿಸಿ.",
    paidStep4: "UPI ಟ್ರಾನ್ಸಾಕ್ಷನ್ ID, ಸ್ಕ್ರೀನ್‌ಶಾಟ್‌ಗಳು, ಕಾಲರ್ ಸಂಖ್ಯೆ ಉಳಿಸಿ.",
  },
  mr: {
    pageTitle: "पैसे देण्यापूर्वी तपासा",
    pageSub: "पेमेंट करण्यापूर्वी आर्थिक धोका समजून घ्या.",
    preCheck: "पेमेंट-पूर्व तपासणी",
    riskResult: "जोखीम परिणाम",
    emptyResult: "UPI ID आणि रक्कम टाका, नंतर पैसे देण्यापूर्वी तपासा.",
    callReason: "कॉलवर कोणीतरी तुम्हाला पैसे पाठवायला सांगत आहे.",
    secretReason: "हे पेमेंट गुप्त ठेवण्यास सांगितले आहे.",
    screenReason: "तुम्हाला स्क्रीन शेअर करण्यास सांगितले आहे.",
    scanQr: "QR स्कॅन करा",
    stopScan: "कॅमेरा बंद करा",
    payTab: "मी पैसे देत आहे / QR",
    collectTab: "कोणीतरी पैसे मागितले आहेत",
    upiLabel: "UPI ID किंवा upi://pay लिंक",
    upiPlaceholder: "name@bank किंवा upi://pay?...",
    amountLabel: "रक्कम",
    noteLabel: "टीप (ऐच्छिक)",
    q1: "तुम्ही कॉलवर आहात आणि पैसे पाठवायला सांगितले जात आहे का?",
    q2: "हे गुप्त ठेवण्यास सांगितले गेले आहे का?",
    q3: "स्क्रीन शेअर करण्यास सांगितले गेले आहे का?",
    yes: "होय",
    no: "नाही",
    pleaseAnswer: "कृपया उत्तर द्या",
    checkBtn: "पेमेंट तपासा",
    checking: "तपासत आहे...",
    dontPay: "अजून पैसे देऊ नका",
    lowRisk: "कोणतीही धोक्याची चिन्हे आढळली नाहीत. तरीही खात्री करा.",
    dontPayShort: "पैसे देऊ नका",
    noWarnShort: "धोका नाही",
    policeBankTip: "जर ते पोलीस किंवा बँक असल्याचे सांगत असतील: फोन कट करा, 1930 वर कॉल करा.",
    sendWhatsapp: "कुटुंबाला WhatsApp वर पाठवा",
    listen: "ऐका",
    dontPayGoBack: "पैसे देऊ नका, परत जा",
    goBack: "परत जा",
    goBackReminder: "चांगला निर्णय. तुमच्या UPI अ‍ॅपमध्ये हे पेमेंट करू नका.",
    history: "अलीकडील तपासण्या",
    emptyHistory: "अजून कोणतीही तपासणी नाही.",
    signInHistory: "अलीकडील तपासण्या पाहण्यासाठी साइन इन करा.",
    collectWarn: (amt) => `मंजूर केल्यास ₹${amt} तुमच्या खात्यातून जातील. तुम्हाला पैसे मिळणार नाहीत.`,
    msgTitle: "संशयास्पद संदेश तपासा",
    msgPlaceholder: "SMS / WhatsApp संदेश येथे पेस्ट करा...",
    msgCheckBtn: "संदेश तपासा",
    msgChecking: "तपासत आहे...",
    ocrBtn: "स्क्रीनशॉट अपलोड (OCR)",
    ocrReading: "स्क्रीनशॉट वाचत आहे...",
    msgScam: "इशारा: हा संदेश फसवणूक वाटतो.",
    msgSafe: "कोणतीही धोक्याची चिन्हे आढळली नाहीत.",
    paidTitle: "मी आधीच पैसे दिले आहेत — आता काय करू?",
    paidSub: "जर तुम्ही आधीच पैसे पाठवले असतील तर लगेच हे करा:",
    getHelp: "मदत घ्या",
    hideHelp: "लपवा",
    paidStep1: "तात्काळ 1930 (राष्ट्रीय सायबर क्राईम हेल्पलाईन) वर कॉल करा.",
    paidStep2: "24 तासांच्या आत cybercrime.gov.in वर तक्रार नोंदवा.",
    paidStep3: "तुमच्या बँकेच्या फ्रॉड डेस्कशी संपर्क साधा.",
    paidStep4: "UPI व्यवहार ID, स्क्रीनशॉट आणि कॉलर नंबर जतन करा.",
  },
};

const REASON_COPY = {
  en: {
    SUSPICIOUS_COLLECT: "This is a payment request that debits your account, not a money-receiving request.",
    WATCHLIST_PAYEE: "This UPI ID is on the high-risk watchlist.",
    NEW_PAYEE: "You have not paid this recipient before.",
    RISKY_QR: "This QR destination is flagged as risky.",
    HIGH_AMOUNT: "This amount is much higher than you usually pay.",
    HISTORICAL_P95_AMOUNT: "This amount is above the 95th-percentile reference in your saved statement history. This is an amount-pattern comparison, not proof of a scam. Verify the amount and recipient independently.",
    SUSPICIOUS_MESSAGE_LANGUAGE: "The message you submitted contains phrases from REKHA’s rule-based scam/coercion list. It may be a false positive; verify the sender through a trusted channel.",
    HIGH_FREQUENCY: "Multiple payments to new payees in the last hour.",
    FD_LIQUIDATION: "A fixed deposit was broken recently.",
    NEW_BENEFICIARY: "A new payee was added recently.",
    LIMIT_INCREASE: "Your payment limit was increased recently.",
    SAFETY_RULE_DISABLED: "A safety setting was turned off recently.",
    PAYMENT_DIRECTION_MISMATCH: "The message promises money in, but approving this payment sends money out.",
    INVOICE_PAYEE_MISMATCH: "The payment recipient differs from the UPI ID on your original invoice.",
    COMMUNITY_FLAGGED: "This UPI ID was reported as a scam by users in this sandbox.",
  },
  bn: {
    pageTitle: "পেমেন্ট করার আগে যাচাই করুন",
    pageSub: "পেমেন্টের আগে আর্থিক ঝুঁকি বুঝুন।",
    preCheck: "প্রি-পেমেন্ট চেক",
    scanQr: "QR স্ক্যান করুন",
    stopScan: "স্ক্যান বন্ধ করুন",
    upiLabel: "UPI ID বা upi://pay লিংক",
    amountLabel: "পরিমাণ",
    noteLabel: "নোট (ঐচ্ছিক)",
    qCall: "আপনি কি কলে আছেন এবং টাকা পাঠাতে বলা হচ্ছে?",
    qSecret: "এটি গোপন রাখতে বলা হয়েছে কি?",
    qScreen: "স্ক্রিন শেয়ার করতে বলা হয়েছে কি?",
    yes: "হ্যাঁ",
    no: "না",
    checkBtn: "পেমেন্ট যাচাই করুন",
    checking: "যাচাই হচ্ছে...",
    riskResult: "ঝুঁকির ফলাফল",
    emptyResult: "UPI ID এবং পরিমাণ লিখুন, তারপর পেমেন্টের আগে যাচাই করুন।",
    dontPay: "এখনই পেমেন্ট করবেন না",
    lowRisk: "কোনো সতর্কতার চিহ্ন পাওয়া যায়নি। তবুও নিশ্চিত করুন।",
    dontPayGoBack: "পেমেন্ট করবেন না, ফিরে যান",
    policeBankTip: "পুলিশ বা ব্যাংক বলে দাবি করলে: কল কাটুন, 1930-এ কল করুন।",
    listen: "শুনুন",
    sendWhatsapp: "পরিবারকে WhatsApp-এ পাঠান",
    history: "সাম্প্রতিক চেক",
    emptyHistory: "এখনও কোনো চেক নেই।",
  },
  ta: {
    pageTitle: "பணம் செலுத்தும் முன் சரிபார்க்கவும்",
    pageSub: "கட்டணம் செலுத்தும் முன் நிதி அபாயத்தைப் புரிந்து கொள்ளுங்கள்.",
    preCheck: "கட்டண முன் சரிபார்ப்பு",
    scanQr: "QR ஸ்கேன் செய்",
    stopScan: "ஸ்கேன் நிறுத்து",
    upiLabel: "UPI ID அல்லது upi://pay இணைப்பு",
    amountLabel: "தொகை",
    noteLabel: "குறிப்பு (விருப்பம்)",
    qCall: "நீங்கள் அழைப்பில் இருக்கிறீர்களா மற்றும் பணம் அனுப்பச் சொல்கிறார்களா?",
    qSecret: "இதை ரகசியமாக வைக்கச் சொன்னார்களா?",
    qScreen: "திரையைப் பகிரச் சொன்னார்களா?",
    yes: "ஆம்",
    no: "இல்லை",
    checkBtn: "கட்டணத்தைச் சரிபார்க்கவும்",
    checking: "சரிபார்க்கிறது...",
    riskResult: "அபாய முடிவு",
    emptyResult: "UPI ID மற்றும் தொகையை உள்ளிட்டு சரிபார்க்கவும்.",
    dontPay: "இப்போது பணம் செலுத்த வேண்டாம்",
    lowRisk: "எச்சரிக்கை அறிகுறிகள் இல்லை. இருப்பினும் உறுதிப்படுத்தவும்.",
    dontPayGoBack: "பணம் செலுத்த வேண்டாம், திரும்பவும்",
    policeBankTip: "போலீஸ் அல்லது வங்கி என கூறினால்: அழைப்பைத் துண்டிக்கவும், 1930-க்கு அழைக்கவும்.",
    listen: "கேளுங்கள்",
    sendWhatsapp: "குடும்பத்திற்கு WhatsApp-ல் அனுப்பவும்",
    history: "சமீபத்திய சரிபார்ப்புகள்",
    emptyHistory: "இதுவரை சரிபார்ப்புகள் இல்லை.",
  },
  te: {
    pageTitle: "చెల్లించే ముందు తనిఖీ చేయండి",
    pageSub: "చెల్లింపు చేసే ముందు ఆర్థిక ప్రమాదాన్ని అర్థం చేసుకోండి.",
    preCheck: "ప్రీ-పేమెంట్ చెక్",
    scanQr: "QR స్కాన్ చేయండి",
    stopScan: "స్కాన్ ఆపండి",
    upiLabel: "UPI ID లేదా upi://pay లింక్",
    amountLabel: "మొత్తం",
    noteLabel: "గమనిక (ఐచ్ఛికం)",
    qCall: "మీరు కాల్‌లో ఉండి డబ్బు పంపమని అడుగుతున్నారా?",
    qSecret: "దీనిని రహస్యంగా ఉంచమని అడిగారా?",
    qScreen: "స్క్రీన్ షేర్ చేయమని అడిగారా?",
    yes: "అవును",
    no: "కాదు",
    checkBtn: "చెల్లింపును తనిఖీ చేయండి",
    checking: "తనిఖీ చేస్తోంది...",
    riskResult: "ప్రమాద ఫలితం",
    emptyResult: "UPI ID మరియు మొత్తం నమోదు చేసి తనిఖీ చేయండి.",
    dontPay: "ఇప్పుడు చెల్లించవద్దు",
    lowRisk: "హెచ్చరిక సంకేతాలు కనిపించలేదు. అయినా నిర్ధారించుకోండి.",
    dontPayGoBack: "చెల్లించవద్దు, వెనక్కి వెళ్లండి",
    policeBankTip: "పోలీసు లేదా బ్యాంకు అని చెబితే: కాల్ కట్ చేసి 1930కు కాల్ చేయండి.",
    listen: "వినండి",
    sendWhatsapp: "కుటుంబానికి WhatsApp చేయండి",
    history: "ఇటీవలి తనిఖీలు",
    emptyHistory: "ఇంకా తనిఖీలు లేవు.",
  },
  gu: {
    pageTitle: "ચૂકવણી કરતા પહેલા તપાસો",
    pageSub: "ચૂકવણી કરતા પહેલા નાણાકીય જોખમ સમજો.",
    preCheck: "ચૂકવણી-પૂર્વ તપાસ",
    scanQr: "QR સ્કેન કરો",
    stopScan: "સ્કેન બંધ કરો",
    upiLabel: "UPI ID અથવા upi://pay લિંક",
    amountLabel: "રકમ",
    noteLabel: "નોંધ (વૈકલ્પિક)",
    qCall: "શું તમે કૉલ પર છો અને પૈસા મોકલવાનું કહેવામાં આવી રહ્યું છે?",
    qSecret: "શું આ ગુપ્ત રાખવાનું કહેવામાં આવ્યું છે?",
    qScreen: "શું સ્ક્રીન શેર કરવાનું કહેવામાં આવ્યું છે?",
    yes: "હા",
    no: "ના",
    checkBtn: "ચૂકવણી તપાસો",
    checking: "તપાસ ચાલુ છે...",
    riskResult: "જોખમ પરિણામ",
    emptyResult: "UPI ID અને રકમ દાખલ કરો, પછી તપાસો.",
    dontPay: "હમણાં ચૂકવણી કરશો નહીં",
    lowRisk: "કોઈ ચેતવણી સંકેત મળ્યા નથી. છતાં ખાતરી કરો.",
    dontPayGoBack: "ચૂકવણી ન કરો, પાછા જાઓ",
    policeBankTip: "જો પોલીસ કે બેંક હોવાનો દાવો કરે તો: કૉલ કાપો, 1930 પર કૉલ કરો.",
    listen: "સાંભળો",
    sendWhatsapp: "પરિવારને WhatsApp મોકલો",
    history: "તાજેતરની તપાસો",
    emptyHistory: "હજી કોઈ તપાસ નથી.",
  },
  kn: {
    pageTitle: "ಪಾವತಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ",
    pageSub: "ಪಾವತಿ ಮಾಡುವ ಮೊದಲು ಹಣಕಾಸಿನ ಅಪಾಯವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ.",
    preCheck: "ಪೂರ್ವ-ಪಾವತಿ ಪರಿಶೀಲನೆ",
    scanQr: "QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
    stopScan: "ಸ್ಕ್ಯಾನ್ ನಿಲ್ಲಿಸಿ",
    upiLabel: "UPI ID ಅಥವಾ upi://pay ಲಿಂಕ್",
    amountLabel: "ಮೊತ್ತ",
    noteLabel: "ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
    qCall: "ನೀವು ಕರೆಯಲ್ಲಿದ್ದೀರಾ ಮತ್ತು ಹಣ ಕಳುಹಿಸಲು ಹೇಳುತ್ತಿದ್ದಾರೆಯೇ?",
    qSecret: "ಇದನ್ನು ರಹಸ್ಯವಾಗಿಡಲು ಹೇಳಿದ್ದಾರೆಯೇ?",
    qScreen: "ಸ್ಕ್ರೀನ್ ಹಂಚಿಕೊಳ್ಳಲು ಹೇಳಿದ್ದಾರೆಯೇ?",
    yes: "ಹೌದು",
    no: "ಇಲ್ಲ",
    checkBtn: "ಪಾವತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ",
    checking: "ಪರಿಶೀಲಿಸುತ್ತಿದೆ...",
    riskResult: "ಅಪಾಯದ ಫಲಿತಾಂಶ",
    emptyResult: "UPI ID ಮತ್ತು ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ ಪರಿಶೀಲಿಸಿ.",
    dontPay: "ಈಗಲೇ ಪಾವತಿಸಬೇಡಿ",
    lowRisk: "ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಚಿಹ್ನೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ಆದರೂ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
    dontPayGoBack: "ಪಾವತಿಸಬೇಡಿ, ಹಿಂತಿರುಗಿ",
    policeBankTip: "ಪೊಲೀಸ್ ಅಥವಾ ಬ್ಯಾಂಕ್ ಎಂದು ಹೇಳಿದರೆ: ಕರೆ ಕಟ್ ಮಾಡಿ, 1930 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.",
    listen: "ಕೇಳಿ",
    sendWhatsapp: "ಕುಟುಂಬಕ್ಕೆ WhatsApp ಮಾಡಿ",
    history: "ಇತ್ತೀಚಿನ ಪರಿಶೀಲನೆಗಳು",
    emptyHistory: "ಇನ್ನೂ ಯಾವುದೇ ಪರಿಶೀಲನೆ ಇಲ್ಲ.",
  },
  mr: {
    pageTitle: "पैसे देण्यापूर्वी तपासा",
    pageSub: "पेमेंट करण्यापूर्वी आर्थिक धोका समजून घ्या.",
    preCheck: "पेमेंट-पूर्व तपासणी",
    scanQr: "QR स्कॅन करा",
    stopScan: "स्कॅन थांबवा",
    upiLabel: "UPI ID किंवा upi://pay लिंक",
    amountLabel: "रक्कम",
    noteLabel: "टीप (ऐच्छिक)",
    qCall: "तुम्ही कॉलवर आहात आणि पैसे पाठवायला सांगितले जात आहे का?",
    qSecret: "हे गुप्त ठेवण्यास सांगितले गेले आहे का?",
    qScreen: "स्क्रीन शेअर करण्यास सांगितले गेले आहे का?",
    yes: "होय",
    no: "नाही",
    checkBtn: "पेमेंट तपासा",
    checking: "तपासत आहे...",
    riskResult: "जोखीम परिणाम",
    emptyResult: "UPI ID आणि रक्कम टाका, नंतर पैसे देण्यापूर्वी तपासा.",
    dontPay: "अजून पैसे देऊ नका",
    lowRisk: "कोणतीही धोक्याची चिन्हे आढळली नाहीत. तरीही खात्री करा.",
    dontPayGoBack: "पैसे देऊ नका, परत जा",
    policeBankTip: "जर ते पोलीस किंवा बँक असल्याचे सांगत असतील: फोन कट करा, 1930 वर कॉल करा.",
    listen: "ऐका",
    sendWhatsapp: "कुटुंबाला WhatsApp वर पाठवा",
    history: "अलीकडील तपासण्या",
    emptyHistory: "अजून कोणतीही तपासणी नाही.",
  },
  hi: {
    SUSPICIOUS_COLLECT: "यह पैसे भेजने का अनुरोध है, पैसे मिलने का नहीं।",
    WATCHLIST_PAYEE: "यह UPI ID ज़्यादा जोखिम वाली निगरानी सूची में है।",
    NEW_PAYEE: "आपने इस प्राप्तकर्ता को पहले भुगतान नहीं किया है।",
    RISKY_QR: "यह QR गंतव्य जोखिम भरा है।",
    HIGH_AMOUNT: "यह रकम आपके आम भुगतान से बहुत ज़्यादा है।",
    HISTORICAL_P95_AMOUNT: "यह रकम आपके सहेजे स्टेटमेंट के 95वें पर्सेंटाइल संदर्भ से अधिक है। यह रकम के पैटर्न की तुलना है, स्कैम का प्रमाण नहीं। रकम और प्राप्तकर्ता की स्वतंत्र रूप से पुष्टि करें।",
    SUSPICIOUS_MESSAGE_LANGUAGE: "आपके दिए संदेश में REKHA की नियम-आधारित स्कैम/दबाव सूची के शब्द हैं। गलत चेतावनी भी हो सकती है; भरोसेमंद माध्यम से भेजने वाले की पुष्टि करें।",
    HIGH_FREQUENCY: "पिछले एक घंटे में नए प्राप्तकर्ताओं को कई भुगतान किए गए हैं।",
    FD_LIQUIDATION: "हाल ही में एक फिक्स्ड डिपॉजिट तोड़ा गया है।",
    NEW_BENEFICIARY: "हाल ही में एक नया प्राप्तकर्ता जोड़ा गया है।",
    LIMIT_INCREASE: "हाल ही में आपकी भुगतान सीमा बढ़ाई गई है।",
    SAFETY_RULE_DISABLED: "हाल ही में एक सुरक्षा नियम बंद किया गया है।",
    PAYMENT_DIRECTION_MISMATCH: "संदेश पैसे मिलने का दावा करता है, लेकिन मंज़ूरी देने से आपके खाते से पैसे जाएंगे।",
    INVOICE_PAYEE_MISMATCH: "भुगतान की UPI ID मूल इनवॉइस में दी गई ID से अलग है।",
    COMMUNITY_FLAGGED: "इस UPI ID को इस सैंडबॉक्स में उपयोगकर्ताओं द्वारा स्कैम के रूप में रिपोर्ट किया गया है।",
  },
};

const VERIFY = {
  refund_qr: ["Do not approve this outgoing payment for a refund. Check the refund in the original order.", "रिफंड के लिए यह भुगतान मंज़ूर न करें। मूल ऑर्डर में रिफंड की पुष्टि करें।"],
  invoice: ["Contact the merchant through the original order or a known number and confirm the destination.", "मूल ऑर्डर या परिचित नंबर से व्यापारी से संपर्क कर UPI ID की पुष्टि करें।"],
  collect: ["Decline the request. Check the refund through the original order or the merchant’s official app.", "अनुरोध अस्वीकार करें। रिफंड की पुष्टि मूल ऑर्डर या व्यापारी के आधिकारिक ऐप से करें।"],
  contact: ["End the call or screen share. Contact the organisation using a number you already trust.", "कॉल या स्क्रीन शेयर बंद करें। संस्था के भरोसेमंद नंबर पर खुद संपर्क करें।"],
  bank: ["Pause the payment. Open your bank app directly and review recent account changes.", "भुगतान रोकें। अपने बैंक ऐप में हाल के बदलाव जांचें।"],
  recipient: ["Contact the recipient through a known number and confirm the UPI ID and amount.", "परिचित नंबर से संपर्क करें और UPI ID तथा रकम की पुष्टि करें।"],
};
const SOURCES = {
  submitted_comparison: ["Your submitted evidence", "आपके दिए हुए विवरण"],
  simulated_bank_feed: ["Simulated bank event", "सिम्युलेटेड बैंक घटना"],
  submitted_event: ["Submitted event", "दर्ज की गई घटना"],
  community_report: ["Community report", "समुदाय की रिपोर्ट"],
  sandbox_watchlist: ["Demo watchlist", "डेमो निगरानी सूची"],
  user_report: ["Your answer", "आपका जवाब"],
  payment_input: ["Payment check", "भुगतान जांच"],
  statement_profile: ["Saved statement profile", "सहेजी गई स्टेटमेंट प्रोफ़ाइल"],
  submitted_message: ["Submitted message", "दिया गया संदेश"],
  customer_saved_scan: ["Saved scan observation (unverified)", "सहेजा स्कैन संकेत (अपुष्ट)"],
};
const ANSWERS = { ACTIVE_CALL: "callReason", TOLD_KEEP_SECRET: "secretReason", ASKED_SCREEN_SHARE: "screenReason" };

function formatCheckTime(iso, lang) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today - target) / 86400000);
  const dayLabel =
    diffDays === 0
      ? lang === "hi" ? "आज" : "Today"
      : diffDays === 1
      ? lang === "hi" ? "कल" : "Yesterday"
      : d.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });
  const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return `${dayLabel}, ${timeStr}`;
}

function YesNoRow({ label, value, onChange, yesLabel, noLabel, showError, errorText }) {
  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-[#151A2D]">{label}</span>
        <div className="flex gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChange(true)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              value === true
                ? "bg-[#CF3A36] text-white border-[#CF3A36]"
                : "bg-white text-[#151A2D] border-[#151A2D]/20 hover:bg-[#F7F3E9]"
            }`}
          >
            {yesLabel}
          </button>
          <button
            type="button"
            onClick={() => onChange(false)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              value === false
                ? "bg-[#151A2D] text-white border-[#151A2D]"
                : "bg-white text-[#151A2D] border-[#151A2D]/20 hover:bg-[#F7F3E9]"
            }`}
          >
            {noLabel}
          </button>
        </div>
      </div>
      {showError && value === null && (
        <div className="text-xs text-[#CF3A36] mt-1">{errorText}</div>
      )}
    </div>
  );
}

export function ProductHome() {
  const location = useLocation();
  const [lang, setLang] = useState(() => localStorage.getItem("rekha_language") === "hi" ? "hi" : "en");
  useEffect(() => {
    const onLanguage = (event) => setLang(event.detail === "hi" ? "hi" : "en");
    window.addEventListener("rekha:language", onLanguage);
    return () => window.removeEventListener("rekha:language", onLanguage);
  }, []);
  const [upiInput, setUpiInput] = useState(() => String(location.state?.scannerPayee || ""));
  const [amount, setAmount] = useState(() => String(location.state?.scannerAmount || ""));
  const [note, setNote] = useState("");
  const [requestMessage, setRequestMessage] = useState(() => String(location.state?.scannerContent || "").slice(0, 2000));
  const [scanEvidenceIds, setScanEvidenceIds] = useState(() => Array.isArray(location.state?.scanEvidenceIds) ? location.state.scanEvidenceIds : []);
  const [invoicePayee, setInvoicePayee] = useState(() => String(location.state?.scannerInvoicePayee || ""));
  const [onCall, setOnCall] = useState(null);
  const [keepSecret, setKeepSecret] = useState(null);
  const [screenShare, setScreenShare] = useState(null);
  const [submittedEmpty, setSubmittedEmpty] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [paused, setPaused] = useState(false);
  const [checkError, setCheckError] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [reminder, setReminder] = useState("");
  const [qrError, setQrError] = useState("");
  const [txType, setTxType] = useState("PAY");
  const [compareText, setCompareText] = useState("");
  const [showCompare, setShowCompare] = useState(false);
  const [msgText, setMsgText] = useState("");
  const [msgResult, setMsgResult] = useState(null);
  const [msgLoading, setMsgLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [showAlreadyPaid, setShowAlreadyPaid] = useState(false);
  const [sarvamWarning, setSarvamWarning] = useState("");
  const [sarvamCopy, setSarvamCopy] = useState({});
  const qrRef = useRef(null);
  const qrAmount = upiInput.trim().toLowerCase().startsWith("upi://pay?")
    ? new URLSearchParams(upiInput.split("?")[1]).get("am")
    : null;
  const hasQrAmount = qrAmount !== null && /^\d+(\.\d{1,2})?$/.test(qrAmount) && Number(qrAmount) > 0;
  const t = COPY[lang] || sarvamCopy[lang] || COPY.en;
  const token = typeof window !== "undefined" ? localStorage.getItem("rekha_token") : null;

  const loadHistory = () => {
    const tok = localStorage.getItem("rekha_token");
    if (!tok) {
      setHistory([]);
      return;
    }
    fetch(`${API}/api/checks`, {
      headers: { Authorization: `Bearer ${tok}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setHistory(Array.isArray(d) ? d : []))
      .catch(() => {});
  };

  useEffect(() => {
    if (lang === "en" || lang === "hi" || sarvamCopy[lang]) return;
    const langMap = { mr: "mr-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", gu: "gu-IN", kn: "kn-IN" };
    const code = langMap[lang];
    if (!code) return;
    const keys = [
      "pageTitle", "pageSub", "preCheck", "upiLabel", "amountLabel", "noteLabel",
      "qCall", "qSecret", "qScreen", "checkBtn", "riskResult", "emptyResult",
      "history", "emptyHistory", "dontPay", "lowRisk", "dontPayGoBack", "policeBankTip",
      "yes", "no", "listen", "sendWhatsapp", "scanQr",
    ];
    const joined = keys.map((k) => COPY.en[k] || "").join("\n");
    fetch(`${API}/api/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: joined, target_language_code: code, source_language_code: "en-IN" }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.configured || !d.translated_text) return;
        const lines = d.translated_text.split("\n");
        if (lines.length === keys.length) {
          const obj = { ...COPY.en };
          keys.forEach((k, i) => {
            if (lines[i]?.trim()) obj[k] = lines[i].trim();
          });
          setSarvamCopy((prev) => ({ ...prev, [lang]: obj }));
        }
      })
      .catch(() => {});
  }, [lang, sarvamCopy]);

  useEffect(() => {
    if (!result || lang === "en" || lang === "hi") {
      setSarvamWarning("");
      return;
    }
    const langMap = { mr: "mr-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", gu: "gu-IN", kn: "kn-IN" };
    const code = langMap[lang];
    if (!code) return;
    const summaryText = result.dont_pay_yet
      ? "Don't pay yet. " + (result.explanation || "")
      : "No warning signs found. Still confirm who you are paying.";
    fetch(`${API}/api/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: summaryText, target_language_code: code, source_language_code: "en-IN" }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.configured && d.translated_text) setSarvamWarning(d.translated_text);
        else setSarvamWarning("");
      })
      .catch(() => setSarvamWarning(""));
  }, [lang, result]);

  useEffect(() => {
    loadHistory();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      try {
        qrRef.current?.stop?.()?.catch?.(() => {});
      } catch {
        // Scanner was not running
      }
    };
  }, []);

  const toggleScanner = async () => {
    setQrError("");
    if (scanning && qrRef.current) {
      try {
        await qrRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      setScanning(false);
      return;
    }
    setScanning(true);
    setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        const scanner = new Html5Qrcode("qr-reader");
        qrRef.current = scanner;
        const onScan = async (decodedText) => {
          setUpiInput(decodedText);
          try {
            await scanner.stop();
          } catch {
            // ignore
          }
          setScanning(false);
        };
        try {
          await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, onScan);
        } catch {
          const cams = await Html5Qrcode.getCameras();
          if (!cams || cams.length === 0) {
            throw new Error("No camera found on this device.");
          }
          await scanner.start(cams[0].id, { fps: 10, qrbox: 220 }, onScan);
        }
      } catch (err) {
        setScanning(false);
        setQrError(err?.message || "Camera access denied or unavailable.");
      }
    }, 100);
  };

  const handleCheck = async (e) => {
    e.preventDefault();
    if (onCall === null || keepSecret === null || screenShare === null) {
      setSubmittedEmpty(true);
      return;
    }
    setSubmittedEmpty(false);
    setLoading(true);
    setPaused(false);
    setCheckError(false);
    setResult(null);
    const isQrLink = upiInput.trim().toLowerCase().startsWith("upi://pay");
    try {
      const tok = localStorage.getItem("rekha_token");
      const headers = { "Content-Type": "application/json" };
      if (tok) headers.Authorization = `Bearer ${tok}`;
      const r = await fetch(`${API}/api/checks`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          transaction_type: isQrLink ? "QR" : txType,
          payee_upi_id: isQrLink ? "" : upiInput.trim(),
          qr_link: isQrLink ? upiInput.trim() : null,
          amount: Number(amount) || 0,
          note,
          request_message: requestMessage,
          scan_evidence_ids: scanEvidenceIds,
          invoice_payee: invoicePayee,
          active_unknown_call: onCall,
          told_keep_secret: keepSecret,
          asked_screen_share: screenShare,
          lang,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Payment check failed");
      setResult({ ...data, lang });
      loadHistory();
    } catch (problem) {
      setCheckError(problem.message);
    } finally {
      setLoading(false);
    }
  };

  const localeIndex = lang === "hi" ? 1 : 0;
  const evidence = (result?.evidence || []).map(({ code, source, ...detail }) => ({
    ...detail,
    code,
    text: t[ANSWERS[code]] || REASON_COPY[lang]?.[code] || code.replaceAll("_", " "),
    label: SOURCES[source]?.[localeIndex],
  }));
  const reasonsList = evidence.length ? evidence.map(({ text }) => text) : [result?.explanation].filter(Boolean);
  const verificationStep = (VERIFY[result?.verification] || VERIFY.recipient)[localeIndex];

  const handleGoBack = () => {
    setUpiInput("");
    setAmount("");
    setNote("");
    setRequestMessage("");
    setScanEvidenceIds([]);
    setInvoicePayee("");
    setOnCall(null);
    setKeepSecret(null);
    setScreenShare(null);
    setResult(null);
    setReminder(t.goBackReminder);
  };

  const speakResult = () => {
    if (!result || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const verdict = result.dont_pay_yet ? t.dontPay : t.lowRisk;
    const nextStep = result.dont_pay_yet ? verificationStep : "";
    const utter = new SpeechSynthesisUtterance(`${verdict}. ${reasonsList.join(" ")} ${nextStep}`);
    utter.lang = lang === "hi" ? "hi-IN" : "en-IN";
    window.speechSynthesis.speak(utter);
  };

  const waHref = result
    ? `https://wa.me/?text=${encodeURIComponent(
        `REKHA check: ${result.payee_upi_id || "QR"}, ₹${Number(result.amount).toLocaleString("en-IN")}. ${
          result.dont_pay_yet ? "Don't pay yet." : "No warning signs found."
        } ${result.explanation}`
      )}`
    : "#";

  return (
    <SidebarLayout title={t.pageTitle} subtitle={t.pageSub} lang={lang}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            aria-label="Language"
            className="px-3 py-1.5 rounded-lg bg-white border border-[#151A2D]/15 text-xs font-semibold cursor-pointer hover:bg-[#F7F3E9]"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="mr">मराठी (Marathi)</option>
            <option value="bn">বাংলা (Bengali)</option>
            <option value="ta">தமிழ் (Tamil)</option>
            <option value="te">తెలుగు (Telugu)</option>
            <option value="gu">ગુજરાતી (Gujarati)</option>
            <option value="kn">ಕನ್ನಡ (Kannada)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Payment Assessment Form */}
          <section className="lg:col-span-6 bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{t.preCheck}</h2>
              <button
                type="button"
                onClick={toggleScanner}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#151A2D]/20 text-xs font-semibold hover:bg-[#F7F3E9] cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                {scanning ? t.stopScan : t.scanQr}
              </button>
            </div>

            {scanning && (
              <div id="qr-reader" className="w-full rounded-lg overflow-hidden border border-[#151A2D]/20" />
            )}
            {qrError && <p className="text-xs text-[#B91C1C] mt-1">{qrError}</p>}

            <form onSubmit={handleCheck} className="space-y-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTxType("PAY");
                    setResult(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    txType === "PAY"
                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                      : "bg-[#F8FAFC] text-[#0F172A] border-[#0F172A]/15"
                  }`}
                >
                  {t.payTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType("COLLECT_REQUEST");
                    setResult(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    txType === "COLLECT_REQUEST"
                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                      : "bg-[#F8FAFC] text-[#0F172A] border-[#0F172A]/15"
                  }`}
                >
                  {t.collectTab}
                </button>
              </div>
              <label className="block text-sm">
                <span className="font-medium text-[#151A2D]/85">{t.upiLabel}</span>
                <input
                  required
                  value={upiInput}
                  onChange={(e) => setUpiInput(e.target.value)}
                  placeholder={t.upiPlaceholder}
                  className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-[#151A2D]/20 focus:outline-none focus:border-[#151A2D]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-sm">
                  <span className="font-medium text-[#151A2D]/85">{t.amountLabel}</span>
                  <div className="mt-1 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-[#151A2D]/70">₹</span>
                    <input
                      required={!hasQrAmount}
                      type="number"
                      inputMode="decimal"
                      min="0.01"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full pl-7 pr-3 py-2.5 rounded-lg border border-[#151A2D]/20 tabular-nums focus:outline-none focus:border-[#151A2D]"
                    />
                  </div>
                </label>

                <label className="block text-sm">
                  <span className="font-medium text-[#151A2D]/85">{t.noteLabel}</span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-[#151A2D]/20 focus:outline-none focus:border-[#151A2D]"
                  />
                </label>
              </div>

              <div className="divide-y divide-[#151A2D]/10 border-y border-[#151A2D]/10 py-1">
                <YesNoRow label={t.q1} value={onCall} onChange={setOnCall} yesLabel={t.yes} noLabel={t.no} showError={submittedEmpty} errorText={t.pleaseAnswer} />
                <YesNoRow label={t.q2} value={keepSecret} onChange={setKeepSecret} yesLabel={t.yes} noLabel={t.no} showError={submittedEmpty} errorText={t.pleaseAnswer} />
                <YesNoRow label={t.q3} value={screenShare} onChange={setScreenShare} yesLabel={t.yes} noLabel={t.no} showError={submittedEmpty} errorText={t.pleaseAnswer} />
              </div>

              <details className="rounded-lg border border-slate-200 p-3">
                <summary className="cursor-pointer font-semibold">{lang === "hi" ? "संदेश या इनवॉइस जांचें" : "Compare a message or invoice"}</summary>
                <label className="mt-3 block text-sm font-medium">
                  {lang === "hi" ? "भुगतान या रिफंड संदेश" : "Payment or refund message"}
                  <textarea maxLength={2000} value={requestMessage} onChange={event => setRequestMessage(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 p-2" />
                </label>
                <label className="mt-3 block text-sm font-medium">
                  {lang === "hi" ? "मूल इनवॉइस की UPI ID" : "UPI ID from the original invoice"}
                  <input maxLength={100} value={invoicePayee} onChange={event => setInvoicePayee(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 p-2" />
                </label>
              </details>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white font-semibold cursor-pointer transition-colors"
              >
                {loading ? t.checking : t.checkBtn}
              </button>
            </form>
          </section>

          {/* Right: Live Risk Result + Recent Checks */}
          <div className="lg:col-span-6 space-y-6">
            <section className="bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs">
              <h2 className="text-base font-semibold mb-4">{t.riskResult}</h2>
              {checkError && <p role="alert" className="text-sm text-red-700">
                {lang === "hi" ? "जांच पूरी नहीं हुई। फिर कोशिश करें।" : checkError}
              </p>}
              {!result ? (
                <div className="py-8 text-center text-sm text-[#475569]">
                  {reminder ? (
                    <span className="font-semibold text-[#15803D]">{reminder}</span>
                  ) : (
                    t.emptyResult || "Enter a UPI ID and amount, then check before you pay."
                  )}
                </div>
              ) : (
                <div className={`p-5 rounded-xl border-2 space-y-4 ${result.dont_pay_yet ? "border-[#CF3A36] bg-[#CF3A36]/5" : "border-[#475569]/30 bg-[#F8FAFC]"}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {result.dont_pay_yet ? (
                        <ShieldAlert className="w-5 h-5 text-[#CF3A36]" />
                      ) : (
                        <CheckCircle2 className="w-5 h-5 text-[#475569]" />
                      )}
                      <span className={`text-lg font-bold ${result.dont_pay_yet ? "text-[#CF3A36]" : "text-[#475569]"}`}>
                        {result.dont_pay_yet ? t.dontPay : t.lowRisk}
                      </span>
                    </div>
                  </div>
                  {(result.transaction_type === "COLLECT_REQUEST" ||
                    (result.reason_codes || []).includes("SUSPICIOUS_COLLECT")) && (
                    <div className="p-3.5 rounded-lg bg-[#B91C1C] text-white text-sm font-bold">
                      {t.collectWarn(Number(result.amount).toLocaleString("en-IN"))}
                    </div>
                  )}
                  <ul className="space-y-1 text-sm text-[#151A2D]/85 list-disc pl-4">
                    {evidence.map(({ code, text, label, message_excerpt, invoice_payee, payment_payee, current_amount_minor, historical_p95_minor }) => (
                      <li key={code} role={code === "HISTORICAL_P95_AMOUNT" ? "note" : undefined}
                        className={code === "HISTORICAL_P95_AMOUNT" ? "rounded border border-[#B91C1C]/35 bg-[#B91C1C]/5 p-2 text-[#8A1C16]" : ""}>
                        <span className="mr-2 rounded bg-white px-2 py-0.5 text-xs font-semibold">{label}</span>{text}
                        {code === "HISTORICAL_P95_AMOUNT" && current_amount_minor != null && historical_p95_minor != null && <div className="mt-1 text-xs">
                          {lang === "hi" ? "प्रस्तावित रकम " : "Proposed amount "}₹{(current_amount_minor / 100).toLocaleString("en-IN")} · {lang === "hi" ? "ऐतिहासिक संदर्भ " : "historical reference "}₹{(historical_p95_minor / 100).toLocaleString("en-IN")}
                        </div>}
                        {message_excerpt && <div className="mt-1"><q>{message_excerpt}</q><p>Payment direction: outgoing</p></div>}
                        {invoice_payee && <div className="mt-1"><p>Original invoice: {invoice_payee}</p><p>Payment destination: {payment_payee}</p></div>}
                      </li>
                    ))}
                  </ul>
                  {sarvamWarning && (
                    <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#1D4ED8]/20 text-sm text-[#0F172A]">
                      {sarvamWarning}
                    </div>
                  )}
                  {result.dont_pay_yet && (
                    <div className="p-3 rounded-lg bg-[#CF3A36]/10 text-sm font-bold text-[#CF3A36]">
                      <strong>{lang === "hi" ? "अगला कदम" : "What to do now"}</strong>
                      <p className="mt-1">{verificationStep}</p>
                    </div>
                  )}
                  <p className="text-xs text-slate-700">
                    {result.bank_context === "simulated"
                      ? (lang === "hi" ? "सिम्युलेटेड बैंक इतिहास शामिल है।" : "This check includes simulated bank history.")
                      : (lang === "hi" ? "बैंक इतिहास उपलब्ध नहीं है।" : "Bank history unavailable.")}
                  </p>
                  {result.assessment_context && <p className="text-xs text-slate-700" role="note">
                    {lang === "hi" ? "स्टेटमेंट प्रोफ़ाइल: " : "Statement profile: "}
                    {result.assessment_context.profile?.status === "available"
                      ? (lang === "hi" ? "ताज़ा और तुलना में इस्तेमाल हुई।" : "current and used for the amount comparison.")
                      : result.assessment_context.profile?.status === "outdated"
                        ? (lang === "hi" ? "पुरानी; वर्तमान तुलना में इस्तेमाल नहीं हुई।" : "outdated and not used as a current amount baseline.")
                        : result.assessment_context.profile?.status === "limited"
                          ? (lang === "hi" ? "सीमित; वर्तमान तुलना में इस्तेमाल नहीं हुई।" : "limited and not used as an amount baseline.")
                          : result.assessment_context.profile?.status === "disabled"
                            ? (lang === "hi" ? "सुविधा बंद है।" : "feature disabled.")
                            : (lang === "hi" ? "उपलब्ध नहीं।" : "unavailable.")}
                    {lang === "hi" ? " नियम-आधारित स्कोर संभावना नहीं है और इस जांच में लाइव बैंक या डिवाइस की पुष्टि शामिल नहीं है।" : " The rule score is not a probability; this check has no live bank or device verification."}
                  </p>}
                  {!!result.assessment_context?.saved_scan_evidence?.length && <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="note">
                    {lang === "hi" ? "आपके चुने हुए स्कैन संकेत शामिल हैं। संदेश और भेजने वाले की स्वतंत्र पुष्टि नहीं हुई; इन्हें अकेले धोखाधड़ी का प्रमाण न मानें।" :
                      "Your selected scan observations are included. The content and sender were not independently verified; these observations alone do not prove fraud."}
                  </p>}
                  <p className="text-sm"><Link className="font-semibold text-red-800 underline" to="/recovery">Need urgent help after a suspected fraud? Call 1930 or open the Recovery Centre.</Link></p>
                  {import.meta.env.VITE_REKHA_V2_HYBRID_ASSESSMENT === "true" &&
                    result.assessment_context?.hybrid_assessment?.model && <p className="text-xs text-slate-700" role="note">
                      {lang === "hi" ? "सत्यापित संगत ML मॉडल उपलब्ध नहीं है; इस जांच में मॉडल अनुमान शामिल नहीं है और समीक्षा उपलब्ध नियमों व संकेतों पर आधारित है।" :
                        "No validated compatible ML model is available; no model prediction is included, and the review uses available rules and evidence."}
                    </p>}
                  {result.dont_pay_yet && (
                    <button type="button" onClick={() => setPaused(true)} disabled={paused}
                      className="w-full rounded-xl bg-[#CF3A36] py-3 text-sm font-semibold text-white disabled:opacity-60">
                      {lang === "hi" ? "भुगतान जांच रोकें" : "Pause payment check"}
                    </button>
                  )}
                  {paused && <p role="status" className="text-sm font-semibold">
                    {lang === "hi" ? "जांच रुकी है। पुष्टि तक अपने UPI ऐप में आगे न बढ़ें।" : "Check paused. Leave the payment unconfirmed in your UPI app while you verify."}
                  </p>}
                  <button
                    type="button"
                    onClick={handleGoBack}
                    className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-sm font-semibold cursor-pointer"
                  >
                    {result.dont_pay_yet ? t.dontPayGoBack : t.goBack}
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={speakResult}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-white border border-[#151A2D]/20 text-sm font-medium hover:bg-[#F7F3E9] cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      {t.listen}
                    </button>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 flex-1 py-2.5 rounded-lg bg-white border border-[#151A2D]/20 text-sm font-medium hover:bg-[#F7F3E9]"
                    >
                      <Share2 className="w-4 h-4" />
                      {t.sendWhatsapp}
                    </a>
                  </div>
                </div>
              )}
            </section>

            <section className="bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-[#151A2D]/60" />
                <h2 className="text-base font-semibold">{t.history}</h2>
              </div>
              {!token ? (
                <p className="text-sm text-[#475569]">
                  {t.signInHistory}
                </p>
              ) : history.length === 0 ? (
                <p className="text-sm text-[#151A2D]/60">{t.emptyHistory}</p>
              ) : (
                <div className="divide-y divide-[#151A2D]/10 text-sm">
                  {history.slice(0, 5).map((h) => (
                    <div key={h.check_id} className="py-2.5 flex justify-between items-center tabular-nums">
                      <div>
                        <div className="font-medium">{h.payee_upi_id || "QR"} · ₹{Number(h.amount).toLocaleString("en-IN")}</div>
                        {h.created_at && (
                          <div className="text-xs text-[#475569]">
                            {formatCheckTime(h.created_at, lang)}
                          </div>
                        )}
                      </div>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded ${h.dont_pay_yet ? "bg-[#CF3A36]/10 text-[#CF3A36]" : "bg-[#1B7A4E]/10 text-[#1B7A4E]"}`}>
                        {h.dont_pay_yet ? (t.dontPayShort || "Don't pay") : (t.noWarnShort || "No warning signs")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Scam Message Checker + I Already Paid Help */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs space-y-3">
            <h2 className="text-base font-semibold">
              {t.msgTitle}
            </h2>
            <textarea
              rows={3}
              value={msgText}
              onChange={(e) => {
                setMsgText(e.target.value);
                setMsgResult(null);
              }}
              placeholder={t.msgPlaceholder}
              className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={msgLoading || !msgText.trim()}
                onClick={async () => {
                  setMsgLoading(true);
                  try {
                    const r = await fetch(`${API}/api/message-check`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ text: msgText }),
                    });
                    setMsgResult(await r.json());
                  } finally {
                    setMsgLoading(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {msgLoading ? t.msgChecking : t.msgCheckBtn}
              </button>
              <label className="px-3 py-2 rounded-lg border border-[#0F172A]/20 bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer">
                {ocrLoading ? t.ocrReading : t.ocrBtn}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={ocrLoading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setOcrLoading(true);
                    setMsgResult(null);
                    try {
                      const { default: Tesseract } = await import("tesseract.js");
                      const { data } = await Tesseract.recognize(file, "eng+hin");
                      if (data?.text?.trim()) setMsgText(data.text.trim());
                    } finally {
                      setOcrLoading(false);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            </div>
            {msgResult && (
              <div
                className={`p-3 rounded-lg border text-sm ${
                  msgResult.flagged || msgResult.is_scam_likely
                    ? "border-[#B91C1C]/40 bg-[#B91C1C]/5 text-[#B91C1C]"
                    : "border-[#475569]/30 bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                <div className="font-semibold">
                  {msgResult.flagged || msgResult.is_scam_likely ? t.msgScam : t.msgSafe}
                </div>
                {(msgResult.matched_phrases || msgResult.matches)?.length > 0 && (
                  <div className="text-xs mt-1">
                    Matched: {(msgResult.matched_phrases || msgResult.matches).join(", ")}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="lg:col-span-6 bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {t.paidTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShowAlreadyPaid((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-[#B91C1C]/30 text-[#B91C1C] text-xs font-semibold cursor-pointer hover:bg-[#B91C1C]/5"
              >
                {showAlreadyPaid ? t.hideHelp : t.getHelp}
              </button>
            </div>
            <p className="text-xs text-[#475569]">
              {t.paidSub}
            </p>
            {showAlreadyPaid && (
              <ol className="list-decimal pl-5 space-y-1.5 text-sm text-[#0F172A]">
                <li>{t.paidStep1}</li>
                <li>{t.paidStep2}</li>
                <li>{t.paidStep3}</li>
                <li>{t.paidStep4}</li>
              </ol>
            )}
          </section>
        </div>
      </div>
    </SidebarLayout>
  );
}
