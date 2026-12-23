import { Router } from "express";
import { DoctorProfile, User, Availability } from "../models/index.js";
import { auth, allow } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
const router = Router();
router.get("/", asyncHandler(async(req,res)=>{
  const q={ verificationStatus:"APPROVED",active:true };
  if(req.query.specialization) q.specialization=new RegExp(String(req.query.specialization).replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i");
  if(req.query.district) q.district=new RegExp(`^${String(req.query.district).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}$`,"i");
  const profiles=await DoctorProfile.find(q).populate("user","name avatar").limit(60);
  const search=String(req.query.search||"").toLowerCase();
  const filtered=profiles.filter(p=>!search || p.user?.name?.toLowerCase().includes(search) || p.specialization.toLowerCase().includes(search));
  const doctors=await Promise.all(filtered.map(async p=>({...p.toObject(),availability:await Availability.find({doctor:p.user._id,active:true}).sort({weekday:1,startTime:1})})));
  res.json({ doctors });
}));
router.get("/:id", asyncHandler(async(req,res)=>{
  const profile=await DoctorProfile.findOne({user:req.params.id,verificationStatus:"APPROVED",active:true}).populate("user","name avatar");
  if(!profile) return res.status(404).json({message:"Doctor not found."});
  const availability=await Availability.find({doctor:req.params.id,active:true});
  res.json({doctor:profile,availability});
}));
router.patch("/me/profile",auth,allow("DOCTOR"),asyncHandler(async(req,res)=>{
  const allowed=["specialization","qualification","experienceYears","fee","bio","imageUrl","chamberName","chamberAddress","district","division"];
  const update=Object.fromEntries(Object.entries(req.body).filter(([k])=>allowed.includes(k)));
  const profile=await DoctorProfile.findOneAndUpdate({user:req.user._id},{$set:update},{new:true,runValidators:true});
  res.json({profile});
}));
router.put("/me/availability",auth,allow("DOCTOR"),asyncHandler(async(req,res)=>{
  const rows=Array.isArray(req.body.slots)?req.body.slots:[];
  await Availability.deleteMany({doctor:req.user._id});
  const docs=rows.filter(x=>x.active).flatMap(x=>[[x.startTime,x.endTime],[x.startTime2,x.endTime2]].filter(([a,b])=>a&&b&&a<b).map(([startTime,endTime])=>({doctor:req.user._id,weekday:x.weekday,startTime,endTime,slotMinutes:x.slotMinutes||30,active:true})));
  const saved=docs.length?await Availability.insertMany(docs):[];
  res.json({availability:saved});
}));
export default router;
