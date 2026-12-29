import { useEffect, useRef, useState } from "react";
import Tesseract from "tesseract.js";
import { Html5Qrcode } from "html5-qrcode";
import { QrCode, ShieldAlert, CheckCircle2, Share2, Clock, Volume2 } from "lucide-react";
import SidebarLayout from "../components/SidebarLayout";

const API = "http://localhost:8000";

const COPY = {
  en: {
    pageTitle: "Check before you pay",
    pageSub: "Understand financial risk before making a payment.",
    preCheck: "Pre-Payment Check",
    riskResult: "Risk Result",
    callReason: "Someone on a call is telling you to pay.",
    secretReason: "You were asked to keep this payment secret.",
    screenReason: "You were asked to share your screen.",
    scanQr: "Scan QR",
    stopScan: "Close camera",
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
    dontPay: "Don't pay yet",
    lowRisk: "No warning signs found. Still confirm who you are paying.",
    policeBankTip: "If they claim to be police or a bank: hang up, call 1930.",
    sendWhatsapp: "Send to family on WhatsApp",
    listen: "Listen",
    dontPayGoBack: "Don't pay, go back",
    goBackReminder: "Good choice. Do not complete this payment in your UPI app.",
    history: "Recent Checks",
    emptyHistory: "No checks recorded yet.",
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
    pageTitle: "भुगतान से पहले जांचें",
    pageSub: "अपने UPI ऐप में भुगतान करने से पहले जोखिम समझें।",
    preCheck: "भुगतान-पूर्व जांच",
    riskResult: "जोखिम परिणाम",
    emptyResult: "UPI ID और राशि डालें, फिर भुगतान से पहले जांचें।",
    dontPayShort: "भुगतान न करें",
    noWarnShort: "कोई चेतावनी नहीं",
    today: "आज",
    callReason: "कॉल पर कोई आपको पैसे भेजने के लिए कह रहा है।",
    secretReason: "आपको इस भुगतान को गुप्त रखने के लिए कहा गया है।",
    screenReason: "आपको अपनी स्क्रीन शेयर करने के लिए कहा गया है।",
    scanQr: "QR स्कैन करें",
    stopScan: "कैमरा बंद करें",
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
    dontPay: "अभी भुगतान न करें",
    lowRisk: "कोई चेतावनी संकेत नहीं मिला। फिर भी पुष्टि करें कि आप किसे भुगतान कर रहे हैं।",
    policeBankTip: "अगर वे पुलिस या बैंक होने का दावा करते हैं: फोन काटें, 1930 पर कॉल करें।",
    sendWhatsapp: "परिवार को WhatsApp पर भेजें",
    listen: "सुनें",
    dontPayGoBack: "भुगतान न करें, वापस जाएं",
    goBackReminder: "अच्छा निर्णय। अपने UPI ऐप में यह भुगतान पूरा न करें।",
    history: "हाल की जांच",
    emptyHistory: "अभी कोई जांच नहीं है।",
  },
};

const REASON_COPY = {
  en: {
    SUSPICIOUS_COLLECT: "This is a payment request that debits your account, not a money-receiving request.",
    WATCHLIST_PAYEE: "This UPI ID is on the high-risk watchlist.",
    NEW_PAYEE: "You have not paid this recipient before.",
    RISKY_QR: "This QR destination is flagged as risky.",
    HIGH_AMOUNT: "This amount is much higher than you usually pay.",
    HIGH_FREQUENCY: "Multiple payments to new payees in the last hour.",
    FD_LIQUIDATION: "A fixed deposit was broken recently.",
    NEW_BENEFICIARY: "A new payee was added recently.",
    LIMIT_INCREASE: "Your payment limit was increased recently.",
    SAFETY_RULE_DISABLED: "A safety setting was turned off recently.",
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
    HIGH_FREQUENCY: "पिछले एक घंटे में नए प्राप्तकर्ताओं को कई भुगतान किए गए हैं।",
    FD_LIQUIDATION: "हाल ही में एक फिक्स्ड डिपॉजिट तोड़ा गया है।",
    NEW_BENEFICIARY: "हाल ही में एक नया प्राप्तकर्ता जोड़ा गया है।",
    LIMIT_INCREASE: "हाल ही में आपकी भुगतान सीमा बढ़ाई गई है।",
    SAFETY_RULE_DISABLED: "हाल ही में एक सुरक्षा नियम बंद किया गया है।",
    COMMUNITY_FLAGGED: "इस UPI ID को इस सैंडबॉक्स में उपयोगकर्ताओं द्वारा स्कैम के रूप में रिपोर्ट किया गया है।",
  },
};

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
  const [lang, setLang] = useState("en");
  const [upiInput, setUpiInput] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [onCall, setOnCall] = useState(null);
  const [keepSecret, setKeepSecret] = useState(null);
  const [screenShare, setScreenShare] = useState(null);
  const [submittedEmpty, setSubmittedEmpty] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [reminder, setReminder] = useState("");
  const [qrError, setQrError] = useState("");
  const [txType, setTxType] = useState("PAY");
  const [msgText, setMsgText] = useState("");
  const [msgResult, setMsgResult] = useState(null);
  const [msgLoading, setMsgLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [showAlreadyPaid, setShowAlreadyPaid] = useState(false);
  const [sarvamWarning, setSarvamWarning] = useState("");
  const [sarvamCopy, setSarvamCopy] = useState({});
  const qrRef = useRef(null);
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
          amount: Number(amount.replace(/[^0-9]/g, "")) || 0,
          note,
          active_unknown_call: onCall,
          told_keep_secret: keepSecret,
          asked_screen_share: screenShare,
          lang,
        }),
      });
      const data = await r.json();
      setResult({ ...data, lang });
      loadHistory();
    } finally {
      setLoading(false);
    }
  };

  const reasonsList = [];
  if (onCall) reasonsList.push(t.callReason);
  if (keepSecret) reasonsList.push(t.secretReason);
  if (screenShare) reasonsList.push(t.screenReason);
  if (Array.isArray(result?.reason_codes) && result.reason_codes.length > 0) {
    result.reason_codes.forEach((code) => {
      if (REASON_COPY[lang]?.[code]) reasonsList.push(REASON_COPY[lang][code]);
    });
  } else if (result?.explanation) {
    reasonsList.push(result.explanation);
  }

  const handleGoBack = () => {
    setUpiInput("");
    setAmount("");
    setNote("");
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
    const nextStep = result.dont_pay_yet ? t.policeBankTip : "";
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
                  {lang === "hi" ? "मैं पैसे भेज रहा हूँ / QR" : "I am paying / QR"}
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
                  {lang === "hi" ? "किसी ने पैसे मांगे हैं" : "Someone asked me to pay"}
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
                      required
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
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

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white font-semibold cursor-pointer transition-colors"
              >
                {loading ? "Checking..." : t.checkBtn}
              </button>
            </form>
          </section>

          {/* Right: Live Risk Result + Recent Checks */}
          <div className="lg:col-span-6 space-y-6">
            <section className="bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs">
              <h2 className="text-base font-semibold mb-4">{t.riskResult}</h2>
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
                      {lang === "hi"
                        ? `मंज़ूरी देने पर ₹${Number(result.amount).toLocaleString("en-IN")} आपके खाते से जाएंगे। आपको पैसे नहीं मिलेंगे।`
                        : `Approving will SEND ₹${Number(result.amount).toLocaleString("en-IN")}. You will not receive money.`}
                    </div>
                  )}
                  <ul className="space-y-1 text-sm text-[#151A2D]/85 list-disc pl-4">
                    {reasonsList.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                  {sarvamWarning && (
                    <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#1D4ED8]/20 text-sm text-[#0F172A]">
                      {sarvamWarning}
                    </div>
                  )}
                  {result.dont_pay_yet && (
                    <div className="p-3 rounded-lg bg-[#CF3A36]/10 text-sm font-bold text-[#CF3A36]">
                      {t.policeBankTip}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleGoBack}
                    className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-sm font-semibold cursor-pointer"
                  >
                    {result.dont_pay_yet ? t.dontPayGoBack : (lang === "hi" ? "वापस जाएं" : "Go back")}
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
                  {lang === "hi" ? "पिछली जांच देखने के लिए साइन इन करें।" : "Sign in to view recent checks."}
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
              {lang === "hi" ? "संदिग्ध संदेश जांचें" : "Check a suspicious message"}
            </h2>
            <textarea
              rows={3}
              value={msgText}
              onChange={(e) => {
                setMsgText(e.target.value);
                setMsgResult(null);
              }}
              placeholder={
                lang === "hi"
                  ? "SMS / WhatsApp संदेश यहाँ पेस्ट करें..."
                  : "Paste an SMS or WhatsApp message here..."
              }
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
                {msgLoading
                  ? lang === "hi" ? "जांच हो रही है..." : "Checking..."
                  : lang === "hi" ? "संदेश जांचें" : "Check message"}
              </button>
              <label className="px-3 py-2 rounded-lg border border-[#0F172A]/20 bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer">
                {ocrLoading
                  ? lang === "hi" ? "स्क्रीनशॉट पढ़ा जा रहा है..." : "Reading screenshot..."
                  : lang === "hi" ? "स्क्रीनशॉट अपलोड (OCR)" : "Upload screenshot (OCR)"}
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
                  {msgResult.flagged || msgResult.is_scam_likely
                    ? lang === "hi"
                      ? "चेतावनी: यह संदेश धोखाधड़ी जैसा लगता है।"
                      : "Warning: This message looks like a scam."
                    : lang === "hi"
                    ? "कोई चेतावनी संकेत नहीं मिला (यह केवल शब्दों की जांच है)।"
                    : "No warning signs found (phrase-based check; may miss reworded scams)."}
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
                {lang === "hi" ? "मैंने भुगतान कर दिया है — अब क्या करें?" : "I already paid — What to do now"}
              </h2>
              <button
                type="button"
                onClick={() => setShowAlreadyPaid((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-[#B91C1C]/30 text-[#B91C1C] text-xs font-semibold cursor-pointer hover:bg-[#B91C1C]/5"
              >
                {showAlreadyPaid
                  ? lang === "hi" ? "छुपाएं" : "Hide"
                  : lang === "hi" ? "मदद देखें" : "Get help"}
              </button>
            </div>
            <p className="text-xs text-[#475569]">
              {lang === "hi"
                ? "यदि आपने पहले ही पैसे भेज दिए हैं, तो तुरंत ये कदम उठाएं:"
                : "If you already sent money to a suspected scammer, act immediately:"}
            </p>
            {showAlreadyPaid && (
              <ol className="list-decimal pl-5 space-y-1.5 text-sm text-[#0F172A]">
                <li>
                  {lang === "hi"
                    ? "तुरंत राष्ट्रीय साइबर क्राइम हेल्पलाइन 1930 पर कॉल करें।"
                    : "Call 1930 (National Cybercrime Helpline) immediately."}
                </li>
                <li>
                  {lang === "hi"
                    ? "24 घंटे के भीतर cybercrime.gov.in पर शिकायत दर्ज करें।"
                    : "Report at cybercrime.gov.in within 24 hours."}
                </li>
                <li>
                  {lang === "hi"
                    ? "अपने बैंक के फ्रॉड डेस्क से संपर्क कर खाता/लाभार्थी फ्रीज़ कराएं।"
                    : "Contact your bank's fraud desk to freeze the beneficiary."}
                </li>
                <li>
                  {lang === "hi"
                    ? "UPI ट्रांज़ैक्शन ID, स्क्रीनशॉट और कॉलर नंबर सुरक्षित रखें।"
                    : "Save the UPI transaction ID, screenshots, and caller number."}
                </li>
              </ol>
            )}
          </section>
        </div>
      </div>
    </SidebarLayout>
  );
}
