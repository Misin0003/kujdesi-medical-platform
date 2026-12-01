export const symptomSpecialities = [
  "General physician",
  "Neurologist",
  "Dermatologist",
  "Gynecologist",
  "Pediatricians",
  "Gastroenterologist",
];

const symptomRules = [
  { words: /kok|migren|marramend|mpir|kujtes|koncentrim/i, speciality: "Neurologist" },
  { words: /lëkur|lekure|skuq|puç|puq|akne|kruar/i, speciality: "Dermatologist" },
  { words: /bark|stomak|tretj|nauze|vjell|diarre/i, speciality: "Gastroenterologist" },
  { words: /shtatz|menstru|cikël|cikel|gjinek/i, speciality: "Gynecologist" },
  { words: /fëmij|femij|foshnj|bebe/i, speciality: "Pediatricians" },
];

export const matchSymptomSpeciality = (message) =>
  symptomRules.find(({ words }) => words.test(message))?.speciality || null;

export const inferSpeciality = (message) =>
  matchSymptomSpeciality(message) || "General physician";

export const validatedSpeciality = (candidate, fallback) =>
  symptomSpecialities.includes(candidate) ? candidate : fallback;
