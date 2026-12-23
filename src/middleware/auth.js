import jwt from "jsonwebtoken";
import { User } from "../models/index.js";
export async function auth(req, res, next) {
  try {
    const token = req.cookies.mc_token || (req.headers.authorization || "").replace(/^Bearer /, "");
    if (!token) return res.status(401).json({ message: "Please log in." });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || user.status !== "ACTIVE") return res.status(401).json({ message: "Account unavailable." });
    req.user = user; next();
  } catch { return res.status(401).json({ message: "Invalid or expired session." }); }
}
export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ message: "You are not allowed to do this." });
