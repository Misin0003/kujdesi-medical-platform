import jwt from "jsonwebtoken";

const authDoctor = async (req, res, next) => {
  const { dtoken } = req.headers;
  if (!dtoken) {
    return res.status(401).json({
      success: false,
      message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
    });
  }

  try {
    const token_decode = jwt.verify(dtoken, process.env.JWT_SECRET);
    if (token_decode.role !== "doctor" || !token_decode.id || !Number.isFinite(token_decode.exp)) {
      return res.status(401).json({
        success: false,
        message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
      });
    }
    req.body ||= {};
    req.body.docId = token_decode.id;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
    });
  }
};

export default authDoctor;
