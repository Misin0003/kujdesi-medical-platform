const labels = {
  "General physician": "Mjek i përgjithshëm",
  Neurologist: "Neurolog",
  Dermatologist: "Dermatolog",
  Gynecologist: "Gjinekolog",
  Pediatricians: "Pediatër",
  Gastroenterologist: "Gastroenterolog",
};

export const specialityLabel = (value) => labels[value] || value || "";
