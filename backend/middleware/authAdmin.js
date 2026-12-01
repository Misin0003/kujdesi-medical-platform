import jwt from "jsonwebtoken";

// middleware për autentifikimin e administratorit
const authAdmin = async (req, res, next) => {
  try {
    const { atoken } = req.headers;

    if (!atoken || !process.env.JWT_SECRET || !process.env.ADMIN_EMAIL) {
      return res.status(401).json({
        success: false,
        message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
      });
    }

    const token_decode = jwt.verify(atoken, process.env.JWT_SECRET);

    if (token_decode.role !== "admin" || token_decode.sub !== process.env.ADMIN_EMAIL) {
      return res.status(401).json({
        success: false,
        message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
      });
    }

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Nuk jeni të autorizuar, ju lutem kyçuni përsëri.",
    });
  }
};

export default authAdmin;
