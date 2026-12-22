"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "en" | "te";

// English text is the key, so a missing translation just shows English.
const TE: Record<string, string> = {
  // navigation
  Home: "హోమ్",
  Entries: "ఖర్చులు",
  Contractors: "కాంట్రాక్టర్లు",
  Settings: "సెట్టింగ్స్",
  Speak: "మాట్లాడండి",
  "Add entry": "ఖర్చు జోడించు",
  "Add by voice": "మాటతో జోడించు",
  Back: "వెనక్కి",

  // sign in / onboarding
  "House Expenses": "ఇంటి ఖర్చులు",
  "Every rupee spent on building the house, in one place.": "ఇల్లు కట్టడానికి పెట్టిన ప్రతి రూపాయి, ఒకే చోట.",
  "Continue with Google": "Google తో కొనసాగండి",
  or: "లేదా",
  "Email me a sign-in link": "సైన్-ఇన్ లింక్ ఈమెయిల్ చేయండి",
  "Sending…": "పంపుతోంది…",
  "Check your email": "మీ ఈమెయిల్ చూడండి",
  "We sent a sign-in link to {email}. Open it on this phone to continue.": "{email} కి సైన్-ఇన్ లింక్ పంపాము. కొనసాగడానికి ఈ ఫోన్‌లోనే దాన్ని తెరవండి.",
  "Use a different email": "వేరే ఈమెయిల్ వాడండి",
  "Only people invited by the owner can see the house data.": "యజమాని ఆహ్వానించిన వారు మాత్రమే ఇంటి వివరాలు చూడగలరు.",
  Welcome: "స్వాగతం",
  "Signed in as {email}.": "{email} గా సైన్ ఇన్ అయ్యారు.",
  "Joining a family member's house?": "కుటుంబ సభ్యుల ఇంట్లో చేరుతున్నారా?",
  "Ask them to invite {email} from Settings, then reload this page.": "సెట్టింగ్స్ నుండి {email} ని ఆహ్వానించమని అడగండి, తర్వాత ఈ పేజీని రీలోడ్ చేయండి.",
  "Or start a new house": "లేదా కొత్త ఇల్లు మొదలుపెట్టండి",
  "House name": "ఇంటి పేరు",
  "Total budget (₹, optional)": "మొత్తం బడ్జెట్ (₹, ఐచ్ఛికం)",
  "You can set or change it later in Settings.": "తర్వాత సెట్టింగ్స్‌లో పెట్టవచ్చు లేదా మార్చవచ్చు.",
  "Create house": "ఇల్లు సృష్టించు",
  "Creating…": "సృష్టిస్తోంది…",
  Reload: "రీలోడ్",
  "Sign out": "సైన్ అవుట్",
  "Our house": "మా ఇల్లు",
  "Something went wrong": "ఏదో తప్పు జరిగింది",
  "Try again": "మళ్ళీ ప్రయత్నించండి",
  "Loading…": "లోడ్ అవుతోంది…",

  // home
  House: "ఇల్లు",
  "Speak an entry": "మాటతో ఖర్చు చెప్పండి",
  "Total spent": "మొత్తం ఖర్చు",
  "{pct}% of {budget}": "{budget} లో {pct}%",
  "{amount} left": "{amount} మిగిలింది",
  "{amount} over": "{amount} ఎక్కువ",
  "Set a budget to track progress →": "బడ్జెట్ పెట్టండి →",
  "Spent in {month}": "{month} లో ఖర్చు",
  "Due to contractors": "కాంట్రాక్టర్లకు బాకీ",
  "By category": "విభాగాల వారీగా",
  "No entries yet": "ఇంకా ఖర్చులు లేవు",
  "Tap + below to add the first expense, or tap Speak and say it.": "మొదటి ఖర్చు కోసం కింద + నొక్కండి, లేదా మాట్లాడండి నొక్కి చెప్పండి.",
  "Contractor balances": "కాంట్రాక్టర్ బాకీలు",
  All: "అన్నీ",
  "Paid {paid} of {agreed}": "{agreed} లో {paid} ఇచ్చారు",
  "Over by {amount}": "{amount} ఎక్కువ",
  due: "బాకీ",
  "Latest entries": "తాజా ఖర్చులు",
  "See all": "అన్నీ చూడండి",
  "by {name}": "{name} ద్వారా",
  You: "మీరు",

  // categories (defaults) and labels
  Mason: "మేస్త్రి",
  Plumber: "ప్లంబర్",
  Carpenter: "కార్పెంటర్",
  Electrician: "ఎలక్ట్రీషియన్",
  Painter: "పెయింటర్",
  Steel: "స్టీల్",
  Cement: "సిమెంట్",
  "Sand and bricks": "ఇసుక, ఇటుకలు",
  Tiles: "టైల్స్",
  Transport: "రవాణా",
  Miscellaneous: "ఇతరాలు",
  Expense: "ఖర్చు",
  Advance: "అడ్వాన్స్",
  "Final payment": "ఫైనల్ పేమెంట్",
  Final: "ఫైనల్",
  Cash: "నగదు",
  UPI: "UPI",
  "Bank transfer": "బ్యాంక్ ట్రాన్స్‌ఫర్",
  Cheque: "చెక్కు",

  // entry form
  "Edit entry": "ఖర్చు మార్చు",
  Entry: "ఖర్చు",
  "This entry no longer exists.": "ఈ ఖర్చు ఇప్పుడు లేదు.",
  "This entry was deleted.": "ఈ ఖర్చు తొలగించబడింది.",
  Restore: "తిరిగి తెచ్చు",
  "Stop listening": "వినడం ఆపు",
  "Speak the entry": "ఖర్చు చెప్పండి",
  "Listening… speak now": "వింటోంది… ఇప్పుడు మాట్లాడండి",
  "Heard:": "విన్నది:",
  "Check the highlighted fields.": "హైలైట్ చేసిన వాటిని సరిచూడండి.",
  "Tap and say it": "నొక్కి చెప్పండి",
  "“Today paid mason Ramesh 5000 advance by UPI”": "“ఈరోజు మేస్త్రి రమేష్‌కి ఐదు వేలు అడ్వాన్స్ UPI లో ఇచ్చాను”",
  "Voice language": "మాట భాష",
  "Amount (₹)": "మొత్తం (₹)",
  "This takes {name} to {paid}, above the agreed {agreed}. You can still save it.":
    "దీనితో {name} కి {paid} అవుతుంది, ఒప్పుకున్న {agreed} కంటే ఎక్కువ. అయినా సేవ్ చేయవచ్చు.",
  Date: "తేదీ",
  Today: "ఈరోజు",
  Category: "విభాగం",
  "Contractor (optional)": "కాంట్రాక్టర్ (ఐచ్ఛికం)",
  "Pick one to count this payment against their agreed amount.": "వారి ఒప్పంద మొత్తంలో లెక్కించడానికి ఎంచుకోండి.",
  "None (general expense)": "ఎవరూ కాదు (సాధారణ ఖర్చు)",
  Type: "రకం",
  "Payment mode": "చెల్లింపు విధానం",
  "Paid to (shop or person)": "ఎవరికి ఇచ్చారు (షాప్ లేదా వ్యక్తి)",
  "e.g. Lakshmi Cement Traders": "ఉదా. లక్ష్మీ సిమెంట్ ట్రేడర్స్",
  "Money given by": "డబ్బు ఇచ్చినవారు",
  "{name} (you)": "{name} (మీరు)",
  Note: "నోట్",
  "Anything to remember": "గుర్తుంచుకోవలసినది",
  "Bill / receipt photos": "బిల్లు / రసీదు ఫోటోలు",
  "Remove photo": "ఫోటో తీసేయి",
  Camera: "కెమెరా",
  "Gallery / PDF": "గ్యాలరీ / PDF",
  "Added by {name} on {when}": "{when} న {name} జోడించారు",
  " · edited by {name} on {when}": " · {when} న {name} మార్చారు",
  Save: "సేవ్",
  "Saving…": "సేవ్ అవుతోంది…",
  "Save + add another": "సేవ్ + ఇంకొకటి",
  "Delete entry": "ఖర్చు తొలగించు",
  "Delete this entry? The owner can restore it for 30 days.": "ఈ ఖర్చు తొలగించాలా? 30 రోజుల వరకు యజమాని తిరిగి తేగలరు.",
  "Delete this photo?": "ఈ ఫోటో తొలగించాలా?",
  "Delete photo": "ఫోటో తొలగించు",
  "Fill in the highlighted fields.": "హైలైట్ చేసిన వాటిని నింపండి.",
  "Saved {amount}": "{amount} సేవ్ అయింది",
  "Entry updated": "ఖర్చు మార్చబడింది",
  "Entry deleted": "ఖర్చు తొలగించబడింది",
  "Entry restored": "ఖర్చు తిరిగి వచ్చింది",
  "Saved, but a photo didn't upload. Open the entry to try again.": "సేవ్ అయింది, కానీ ఫోటో అప్‌లోడ్ కాలేదు. ఖర్చు తెరిచి మళ్ళీ ప్రయత్నించండి.",
  "Microphone permission was denied. Allow it in the browser settings, or use the keyboard's mic.":
    "మైక్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతించండి, లేదా కీబోర్డ్ మైక్ వాడండి.",
  "Didn't hear anything. Tap the mic and try again.": "ఏమీ వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి.",
  "Voice input stopped.": "మాట ఆగిపోయింది.",

  // entries list
  "Export to Excel": "Excel కి ఎగుమతి",
  "Export to CSV": "CSV కి ఎగుమతి",
  "Search note, shop, contractor": "నోట్, షాప్, కాంట్రాక్టర్ వెతకండి",
  From: "నుండి",
  To: "వరకు",
  Contractor: "కాంట్రాక్టర్",
  Anyone: "ఎవరైనా",
  "Clear filters": "ఫిల్టర్లు తీసేయి",
  "{n} entries": "{n} ఖర్చులు",
  "1 entry": "1 ఖర్చు",
  " (filtered)": " (ఫిల్టర్)",
  "Nothing here": "ఇక్కడ ఏమీ లేవు",
  "No entries match. Try clearing the filters.": "సరిపడే ఖర్చులు లేవు. ఫిల్టర్లు తీసేసి చూడండి.",

  // contractors
  "Total balance due": "మొత్తం బాకీ",
  "Add contractor": "కాంట్రాక్టర్ జోడించు",
  "No contractors yet": "ఇంకా కాంట్రాక్టర్లు లేరు",
  "Add your mason, plumber, carpenter or electrician with the agreed amount for the work.":
    "మీ మేస్త్రి, ప్లంబర్, కార్పెంటర్ లేదా ఎలక్ట్రీషియన్‌ని ఒప్పుకున్న మొత్తంతో జోడించండి.",
  "The owner hasn't added any contractors yet.": "యజమాని ఇంకా కాంట్రాక్టర్లను జోడించలేదు.",
  " · finished": " · పని పూర్తి",
  "balance due": "బాకీ",
  "Paid {amount}": "ఇచ్చింది {amount}",
  "Agreed {amount}": "ఒప్పందం {amount}",
  "Hide finished contractors": "పని పూర్తైనవారిని దాచు",
  "Show finished contractors": "పని పూర్తైనవారిని చూపించు",
  "Edit contractor": "కాంట్రాక్టర్ మార్చు",
  Name: "పేరు",
  "e.g. Ramesh (mason)": "ఉదా. రమేష్ (మేస్త్రి)",
  "Trade / category": "పని / విభాగం",
  "Agreed amount for the work (₹)": "పనికి ఒప్పుకున్న మొత్తం (₹)",
  "The original agreed figure. Use Revised below if it changed.": "మొదట ఒప్పుకున్న మొత్తం. మారితే కింద సవరించిన మొత్తం వాడండి.",
  "Revised agreed amount (₹, optional)": "సవరించిన మొత్తం (₹, ఐచ్ఛికం)",
  "Fill this if extra work was agreed. Balance uses the revised figure.": "అదనపు పని ఒప్పుకుంటే నింపండి. బాకీ దీనితో లెక్కిస్తారు.",
  "Phone (optional)": "ఫోన్ (ఐచ్ఛికం)",
  "Start date (optional)": "మొదలైన తేదీ (ఐచ్ఛికం)",
  "Work description (optional)": "పని వివరాలు (ఐచ్ఛికం)",
  "e.g. Full brick work, plastering both floors": "ఉదా. మొత్తం ఇటుక పని, రెండు అంతస్తుల ప్లాస్టరింగ్",
  "Work finished (hide from the main list)": "పని పూర్తైంది (ముఖ్య జాబితా నుండి దాచు)",
  "Contractor updated": "కాంట్రాక్టర్ మార్చబడింది",
  "{name} added": "{name} జోడించబడ్డారు",
  "Not found.": "దొరకలేదు.",
  "Work finished": "పని పూర్తైంది",
  "Since {date}": "{date} నుండి",
  "Paid above agreed": "ఒప్పందం కంటే ఎక్కువ ఇచ్చారు",
  "Balance due": "బాకీ",
  "Originally agreed": "మొదటి ఒప్పందం",
  "Revised agreed": "సవరించిన ఒప్పందం",
  Agreed: "ఒప్పందం",
  "Paid ({n} payments)": "ఇచ్చింది ({n} సార్లు)",
  "Paid (1 payment)": "ఇచ్చింది (1 సారి)",
  "Record a payment to {name}": "{name} కి చెల్లింపు నమోదు",
  "Payment history": "చెల్లింపుల చరిత్ర",
  "No payments yet": "ఇంకా చెల్లింపులు లేవు",
  "Total paid": "మొత్తం ఇచ్చింది",

  // settings
  Language: "భాష",
  "Your name": "మీ పేరు",
  "How others see you": "ఇతరులకు కనిపించే పేరు",
  "Name saved": "పేరు సేవ్ అయింది",
  "House and budget": "ఇల్లు, బడ్జెట్",
  "Total budget (₹)": "మొత్తం బడ్జెట్ (₹)",
  "Leave empty if not decided yet.": "ఇంకా నిర్ణయించకపోతే ఖాళీగా ఉంచండి.",
  Saved: "సేవ్ అయింది",
  Categories: "విభాగాలు",
  "{n} entries ": "{n} ఖర్చులు",
  "Move up": "పైకి",
  "Move down": "కిందకి",
  Rename: "పేరు మార్చు",
  Show: "చూపించు",
  Hide: "దాచు",
  "{name} is back in the list": "{name} మళ్ళీ జాబితాలో ఉంది",
  "{name} hidden; its entries are kept": "{name} దాచబడింది; దాని ఖర్చులు అలాగే ఉంటాయి",
  "New category, e.g. Welder": "కొత్త విభాగం, ఉదా. వెల్డర్",
  Add: "జోడించు",
  "Category added": "విభాగం జోడించబడింది",
  "Family members": "కుటుంబ సభ్యులు",
  Owner: "యజమాని",
  "Can add entries": "ఖర్చులు జోడించగలరు",
  "View only": "చూడటం మాత్రమే",
  Invited: "ఆహ్వానించారు",
  Remove: "తీసేయి",
  "Remove {name}? Their past entries stay.": "{name} ని తీసేయాలా? వారి పాత ఖర్చులు అలాగే ఉంటాయి.",
  "Invited. Ask them to open the app and sign in with that email.": "ఆహ్వానించారు. యాప్ తెరిచి ఆ ఈమెయిల్‌తో సైన్ ఇన్ చేయమని చెప్పండి.",
  "That email is already invited.": "ఆ ఈమెయిల్ ఇప్పటికే ఆహ్వానించబడింది.",
  "Invite by email. They open the app link, sign in with that email (Google or email link), and see this house.":
    "ఈమెయిల్‌తో ఆహ్వానించండి. వారు యాప్ లింక్ తెరిచి, ఆ ఈమెయిల్‌తో సైన్ ఇన్ చేస్తే ఈ ఇల్లు కనిపిస్తుంది.",
  "Can add": "జోడించగలరు",
  Invite: "ఆహ్వానించు",
  "Recently deleted (30 days)": "ఇటీవల తొలగించినవి (30 రోజులు)",
  Restored: "తిరిగి వచ్చింది",
  "Your data": "మీ డేటా",
  "Download every entry ({n}) as an Excel file to keep your own copy.": "అన్ని ఖర్చులు ({n}) Excel ఫైల్‌గా డౌన్‌లోడ్ చేసి మీ దగ్గర ఉంచుకోండి.",
  "Export all to Excel": "అన్నీ Excel కి ఎగుమతి",
  "Signed in as {email}": "{email} గా సైన్ ఇన్ అయ్యారు",
  // houses, password, install
  "Switch house": "ఇల్లు మార్చు",
  Houses: "ఇళ్ళు",
  "Open now": "ఇప్పుడు తెరిచింది",
  Open: "తెరువు",
  "e.g. Second building": "ఉదా. రెండో బిల్డింగ్",
  Cancel: "రద్దు",
  "Add another house": "ఇంకో ఇల్లు జోడించు",
  "Each house has its own budget, contractors, entries and members. Invite your cousin to each house they should see.":
    "ప్రతి ఇంటికి వేరే బడ్జెట్, కాంట్రాక్టర్లు, ఖర్చులు, సభ్యులు ఉంటారు. మీ కజిన్ చూడాల్సిన ప్రతి ఇంటికీ వారిని ఆహ్వానించండి.",
  Password: "పాస్‌వర్డ్",
  "Password saved. Use it with your email next time.": "పాస్‌వర్డ్ సేవ్ అయింది. తర్వాత ఈమెయిల్‌తో దీన్ని వాడండి.",
  "Set or change your password, so you can sign in with email and password on another phone.":
    "పాస్‌వర్డ్ పెట్టండి లేదా మార్చండి, అప్పుడు వేరే ఫోన్‌లో ఈమెయిల్, పాస్‌వర్డ్‌తో సైన్ ఇన్ చేయవచ్చు.",
  "New password (6+ characters)": "కొత్త పాస్‌వర్డ్ (6+ అక్షరాలు)",
  "Set a new password": "కొత్త పాస్‌వర్డ్ పెట్టండి",
  "Sign in": "సైన్ ఇన్",
  "Create account": "ఖాతా తెరవండి",
  "Forgot password": "పాస్‌వర్డ్ మర్చిపోయారు",
  "Forgot password?": "పాస్‌వర్డ్ మర్చిపోయారా?",
  "Send reset link": "రీసెట్ లింక్ పంపండి",
  Email: "ఈమెయిల్",
  "At least 6 characters. You'll stay signed in on this phone.": "కనీసం 6 అక్షరాలు. ఈ ఫోన్‌లో సైన్ ఇన్ అయ్యే ఉంటారు.",
  "Sign in with an email link instead": "బదులుగా ఈమెయిల్ లింక్‌తో సైన్ ఇన్",
  "Back to sign in": "సైన్ ఇన్‌కి వెనక్కి",
  "Wrong email or password. If you never set a password, tap Forgot password.": "ఈమెయిల్ లేదా పాస్‌వర్డ్ తప్పు. పాస్‌వర్డ్ ఎప్పుడూ పెట్టకపోతే, పాస్‌వర్డ్ మర్చిపోయారా నొక్కండి.",
  "Please open the confirmation email we sent you first (only needed once).": "ముందుగా మేము పంపిన నిర్ధారణ ఈమెయిల్ తెరవండి (ఒక్కసారి మాత్రమే).",
  "This email already has an account. Sign in instead.": "ఈ ఈమెయిల్‌కి ఇప్పటికే ఖాతా ఉంది. సైన్ ఇన్ చేయండి.",
  "Too many emails just now. Please wait a few minutes and try again.": "ఇప్పుడే చాలా ఈమెయిల్స్ వెళ్ళాయి. కొన్ని నిమిషాలు ఆగి మళ్ళీ ప్రయత్నించండి.",
  "We sent a confirmation link to {email}. Open it once, and after that just sign in with your password.":
    "{email} కి నిర్ధారణ లింక్ పంపాము. ఒక్కసారి తెరవండి, తర్వాత పాస్‌వర్డ్‌తో సైన్ ఇన్ చేస్తే చాలు.",
  "We sent a link to {email}. Open it to set a new password.": "{email} కి లింక్ పంపాము. కొత్త పాస్‌వర్డ్ పెట్టడానికి తెరవండి.",
  "Install as an app": "యాప్‌గా ఇన్‌స్టాల్ చేయండి",
  "Adds an icon to your home screen. Opens full screen, like any app.": "హోమ్ స్క్రీన్‌పై ఐకాన్ వస్తుంది. మామూలు యాప్ లాగే తెరుచుకుంటుంది.",
  "In Safari tap Share, then Add to Home Screen.": "Safari లో Share నొక్కి, Add to Home Screen ఎంచుకోండి.",
  "In Chrome tap ⋮ (top right), then Install app or Add to Home screen.": "Chrome లో పైన కుడివైపు ⋮ నొక్కి, Install app లేదా Add to Home screen ఎంచుకోండి.",
  Install: "ఇన్‌స్టాల్",
  // update 2: shops, credit, rates, stages, split, WhatsApp
  "+ New shop…": "+ కొత్త షాప్…",
  "+ Quantity × rate (e.g. 50 bags × ₹380)": "+ పరిమాణం × రేటు (ఉదా. 50 బస్తాలు × ₹380)",
  "Add credit bill": "అప్పు బిల్లు జోడించు",
  "Add shop": "షాప్ జోడించు",
  "Add the cement, steel or hardware shops you buy from, especially the ones that give material on credit.":
    "మీరు కొనే సిమెంట్, స్టీల్, హార్డ్‌వేర్ షాపులను జోడించండి, ముఖ్యంగా అప్పుగా సరుకు ఇచ్చేవాటిని.",
  "Add the stages you agreed, e.g. ₹50,000 at plinth, 30% at slab. Payments are matched to stages in order.":
    "ఒప్పుకున్న దశలు జోడించండి, ఉదా. ప్లింత్‌కి ₹50,000, స్లాబ్‌కి 30%. చెల్లింపులు వరుసగా దశలకు లెక్కిస్తాం.",
  "Adds to what you owe this shop. Record payments on the shop's page.": "ఈ షాప్‌కి ఇవ్వాల్సిన దానిలో కలుస్తుంది. చెల్లింపులు షాప్ పేజీలో నమోదు చేయండి.",
  "Agreed amount": "ఒప్పుకున్న మొత్తం",
  "Already owed before using this app (₹, optional)": "యాప్ వాడకముందే ఇవ్వాల్సింది (₹, ఐచ్ఛికం)",
  "Area / quantity": "విస్తీర్ణం / పరిమాణం",
  Average: "సగటు",
  "Bought on credit": "అప్పుగా కొన్నది",
  "Bought on credit (pay later)": "అప్పుగా కొన్నాను (తర్వాత ఇస్తాను)",
  "Compare →": "పోల్చండి →",
  Credit: "అప్పు",
  "Credit bills": "అప్పు బిల్లులు",
  "Delete payment": "చెల్లింపు తొలగించు",
  "Delete stage": "దశ తొలగించు",
  "Delete this payment?": "ఈ చెల్లింపు తొలగించాలా?",
  "Delete this stage?": "ఈ దశ తొలగించాలా?",
  "Edit shop": "షాప్ మార్చు",
  "Fixed amount": "స్థిర మొత్తం",
  Highest: "అత్యధికం",
  "How is the work priced?": "పనికి ధర ఎలా?",
  "Last paid": "చివరి రేటు",
  Lowest: "అతి తక్కువ",
  "Lowest from {shop}": "అతి తక్కువ: {shop}",
  "Mainly sells (optional)": "ముఖ్యంగా అమ్మేది (ఐచ్ఛికం)",
  "Material rates": "సరుకు రేట్లు",
  "No credit bills": "అప్పు బిల్లులు లేవు",
  "No longer buying here (hide from the pick list)": "ఇక ఇక్కడ కొనడం లేదు (జాబితా నుండి దాచు)",
  "No rates yet": "ఇంకా రేట్లు లేవు",
  "No shop": "షాప్ లేదు",
  "No shops yet": "ఇంకా షాపులు లేవు",
  "One-time database update needed": "ఒక్కసారి డేటాబేస్ అప్‌డేట్ కావాలి",
  "Original agreement {amount} is kept; the new figure becomes the revised amount.": "మొదటి ఒప్పందం {amount} అలాగే ఉంటుంది; కొత్త మొత్తం సవరించిన మొత్తం అవుతుంది.",
  "Owed before the app": "యాప్‌కి ముందు బాకీ",
  "Owed to shops": "షాపులకు బాకీ",
  "Paid on the spot": "అక్కడికక్కడే చెల్లించినవి",
  "Paid to shop": "షాప్‌కి ఇచ్చింది",
  "Part of a split bill: total {amount}": "పంచుకున్న బిల్లులో భాగం: మొత్తం {amount}",
  "Payment deleted": "చెల్లింపు తొలగించబడింది",
  "Payment saved": "చెల్లింపు సేవ్ అయింది",
  "Payment stages": "చెల్లింపు దశలు",
  Payments: "చెల్లింపులు",
  Qty: "పరిమాణం",
  Quantity: "పరిమాణం",
  "Quantity × rate": "పరిమాణం × రేటు",
  "Rate (₹ per unit)": "రేటు (ఒక్కోదానికి ₹)",
  "Rate per sq ft / day": "చ.అడుగుకి / రోజుకి రేటు",
  "Record payment": "చెల్లింపు నమోదు",
  "Save payment of {amount}": "{amount} చెల్లింపు సేవ్",
  "Share on WhatsApp": "WhatsApp లో పంపండి",
  Shop: "షాప్",
  "Shop (optional)": "షాప్ (ఐచ్ఛికం)",
  "Shop credit, stage payments, quantity × rate and split bills appear after you run supabase/migrations/002_site_features.sql in Supabase (SQL Editor → New query → paste → Run). Everything else keeps working.":
    "Supabase లో supabase/migrations/002_site_features.sql రన్ చేసిన తర్వాత షాప్ అప్పు, దశల చెల్లింపులు, పరిమాణం × రేటు, బిల్లు పంచుకోవడం కనిపిస్తాయి. మిగతావన్నీ పని చేస్తాయి.",
  "Shop name": "షాప్ పేరు",
  "Shop name, e.g. Sri Sai Hardware": "షాప్ పేరు, ఉదా. శ్రీ సాయి హార్డ్‌వేర్",
  Shops: "షాపులు",
  Split: "పంచుకున్నది",
  "Split from {house}": "{house} నుండి పంచుకున్నది",
  "Split this bill with another house": "ఈ బిల్లును ఇంకో ఇంటితో పంచుకోండి",
  "Stage, e.g. Ground floor slab": "దశ, ఉదా. గ్రౌండ్ ఫ్లోర్ స్లాబ్",
  "Stages add up to {planned}; agreed is {agreed}.": "దశల మొత్తం {planned}; ఒప్పందం {agreed}.",
  "Still to pay": "ఇంకా ఇవ్వాల్సింది",
  "The amount above is filled in for you. Change it if transport or loading was extra.": "పై మొత్తం దానంతట అదే నిండుతుంది. రవాణా, లోడింగ్ అదనంగా ఉంటే మార్చండి.",
  "This house's share (%)": "ఈ ఇంటి వాటా (%)",
  Unit: "యూనిట్",
  "Used to send them their statement on WhatsApp.": "WhatsApp లో వారి లెక్క పంపడానికి.",
  "When you add a purchase, tap “Quantity × rate” (e.g. 50 bags × ₹380). Rates show up here.": "కొనుగోలు జోడించేటప్పుడు “పరిమాణం × రేటు” నొక్కండి (ఉదా. 50 బస్తాలు × ₹380). రేట్లు ఇక్కడ కనిపిస్తాయి.",
  "to pay": "ఇవ్వాలి",
  "{a} for {h1}, {b} for {h2}": "{h1} కి {a}, {h2} కి {b}",
  "{n} purchases": "{n} కొనుగోళ్లు",
  "{paid} of {amount} paid": "{amount} లో {paid} ఇచ్చారు",
  "{qty} {unit} × {rate}": "{qty} {unit} × {rate}",
  "₹ or %": "₹ లేదా %",
  "₹ rate": "₹ రేటు",
  Paid: "ఇచ్చేశారు",
  "Part paid": "కొంత ఇచ్చారు",
  Due: "బాకీ",
  Foundation: "పునాది",
  "Plinth / basement": "ప్లింత్ / బేస్‌మెంట్",
  "Ground floor slab": "గ్రౌండ్ ఫ్లోర్ స్లాబ్",
  "First floor slab": "ఫస్ట్ ఫ్లోర్ స్లాబ్",
  "Second floor slab": "సెకండ్ ఫ్లోర్ స్లాబ్",
  "Brick work": "ఇటుక పని",
  Plastering: "ప్లాస్టరింగ్",
  Flooring: "ఫ్లోరింగ్",
  "Final finishing": "చివరి ఫినిషింగ్",
  "Borewell and water tanker": "బోర్‌వెల్, నీళ్ల ట్యాంకర్",
  "Permissions and fees": "అనుమతులు, ఫీజులు (GHMC/HMDA)",
  "Electricity and water connection": "కరెంట్, నీటి కనెక్షన్",
  "Daily labour": "రోజు కూలీ",
  Centring: "సెంట్రింగ్",
  "Architect and engineer": "ఆర్కిటెక్ట్, ఇంజనీర్",
};

type Vars = Record<string, string | number>;

function fill(s: string, vars?: Vars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function translate(lang: Lang, text: string, vars?: Vars): string {
  return fill(lang === "te" ? (TE[text] ?? text) : text, vars);
}

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (text: string, vars?: Vars) => string;
  /** BCP-47 locale for dates and speech recognition. */
  locale: string;
}

const Ctx = createContext<I18n>({ lang: "en", setLang: () => {}, t: (s, v) => fill(s, v), locale: "en-IN" });

export function useI18n(): I18n {
  return useContext(Ctx);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const saved = localStorage.getItem("lang");
    // Reading the saved choice after mount keeps the static HTML identical for everyone.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "te" || saved === "en") setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "te" ? "te" : "en-IN";
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("lang", l);
    setLangState(l);
  }, []);
  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: (s, v) => translate(lang, s, v), locale: lang === "te" ? "te-IN" : "en-IN" }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={`inline-flex rounded-full border border-line bg-surface p-0.5 text-sm font-semibold ${className ?? ""}`} role="group" aria-label="Language / భాష">
      {(
        [
          ["en", "English"],
          ["te", "తెలుగు"],
        ] as const
      ).map(([l, label]) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`rounded-full px-3.5 py-1.5 ${lang === l ? "bg-brand text-white" : "text-ink-soft"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
