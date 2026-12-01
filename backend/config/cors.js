const localDevelopmentOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
];

export const createCorsOptions = (origins = process.env.CORS_ORIGINS) => {
  const allowedOrigins = new Set(
    (origins || localDevelopmentOrigins.join(","))
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  return {
    origin(origin, callback) {
      // Requests without an Origin header are not browser cross-origin requests.
      callback(null, !origin || allowedOrigins.has(origin));
    },
  };
};

export default createCorsOptions();
