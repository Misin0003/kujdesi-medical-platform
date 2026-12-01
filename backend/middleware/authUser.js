import jwt from "jsonwebtoken";

// middleware për autentifikimin e përdoruesit
const authUser = async (req, res, next) => {
  const { token } = req.headers;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
    });
  }

  try {
    const token_decode = jwt.verify(token, process.env.JWT_SECRET);
    if (token_decode.role !== "patient" || !token_decode.id || !Number.isFinite(token_decode.exp)) {
      return res.status(401).json({
        success: false,
        message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
      });
    }

    req.body ||= {};
    req.body.userId = token_decode.id;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
    });
  }
};

export default authUser;
