// The languages a user can fix the replies to. The server uses `name` in its prompt, the app
// shows `label`, and `mic` tells the browser which language to listen for.
export const LANGUAGES = {
  hinglish: { label: "Hinglish", name: "Hinglish", mic: "en-IN" },
  hi: { label: "हिन्दी", name: "Hindi", mic: "hi-IN" },
  en: { label: "English", name: "English", mic: "en-IN" },
  mr: { label: "मराठी", name: "Marathi", mic: "mr-IN" },
  gu: { label: "ગુજરાતી", name: "Gujarati", mic: "gu-IN" },
  pa: { label: "ਪੰਜਾਬੀ", name: "Punjabi (Gurmukhi script)", mic: "pa-IN" },
  bn: { label: "বাংলা", name: "Bengali", mic: "bn-IN" },
  ta: { label: "தமிழ்", name: "Tamil", mic: "ta-IN" },
  te: { label: "తెలుగు", name: "Telugu", mic: "te-IN" },
  kn: { label: "ಕನ್ನಡ", name: "Kannada", mic: "kn-IN" },
  ml: { label: "മലയാളം", name: "Malayalam", mic: "ml-IN" },
  ur: { label: "اردو", name: "Urdu", mic: "ur-IN" },
  ar: { label: "العربية", name: "Arabic", mic: "ar-SA" },
  es: { label: "Español", name: "Spanish", mic: "es-ES" },
  fr: { label: "Français", name: "French", mic: "fr-FR" },
};
