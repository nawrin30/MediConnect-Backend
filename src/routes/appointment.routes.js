import { Router } from "express";
import { Appointment, DoctorProfile, Notification, Availability, Payment } from "../models/index.js";
import { auth, allow } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
const router=Router();
router.use(auth);
router.post("/",allow("PATIENT"),asyncHandler(async(req,res)=>{
  const {doctorId,startsAt,reason}=req.body;
  const date=new Date(startsAt);
  if(!doctorId || !Number.isFinite(date.getTime()) || date<=new Date()) return res.status(400).json({message:"Choose a valid future appointment time."});
  const profile=await DoctorProfile.findOne({user:doctorId,verificationStatus:"APPROVED",active:true});
  if(!profile) return res.status(404).json({message:"Approved doctor not found."});
  // Interpret the requested visit using Bangladesh local chamber time.
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
  const part=(type)=>parts.find(x=>x.type===type)?.value||"";
  const weekdayMap={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
  const weekday=weekdayMap[part("weekday")];
  const requestedMinutes=Number(part("hour"))*60+Number(part("minute"));
  const schedules=await Availability.find({doctor:doctorId,weekday,active:true});
  const insideSchedule=schedules.some(slot=>{const [sh,sm]=String(slot.startTime||"").split(":").map(Number);const [eh,em]=String(slot.endTime||"").split(":").map(Number);const start=sh*60+sm,end=eh*60+em;return Number.isFinite(start)&&Number.isFinite(end)&&requestedMinutes>=start&&requestedMinutes+30<=end;});
  if(!insideSchedule) return res.status(400).json({message:"The selected time is outside this doctor's chamber hours or the doctor is closed that day."});
  const end=new Date(date.getTime()+30*60000);
  const conflict=await Appointment.findOne({doctor:doctorId,status:{$in:["PENDING","CONFIRMED"]},startsAt:{$lt:end,$gte:new Date(date.getTime()-30*60000)}});
  if(conflict) return res.status(409).json({message:"This appointment slot is no longer available."});
  const appointment = await Appointment.create({
    patient: req.user._id,
    doctor: doctorId,
    startsAt: date,
    reason,
    fee: profile.fee,
    paymentStatus: "PENDING"
  });

  const payment = await Payment.create({
    appointment: appointment._id,
    patient: req.user._id,
    amount: Number(profile.fee || 0),
    currency: "BDT",
    status: "PENDING",
    gateway: "SSLCOMMERZ_SANDBOX"
  });

  await Notification.create({
    user: doctorId,
    title: "New appointment request",
    message: `A patient requested an appointment for ${date.toLocaleString()}.`,
    type: "APPOINTMENT"
  });

  res.status(201).json({
    appointment,
    payment,
    message: "Appointment booked. Payment is pending."
  });
}));
router.get("/me",asyncHandler(async(req,res)=>{
  const q=req.user.role==="PATIENT"?{patient:req.user._id}:req.user.role==="DOCTOR"?{doctor:req.user._id}:{};
  const appointments=await Appointment.find(q).populate("patient","name").populate("doctor","name").sort({startsAt:-1}).limit(100);
  res.json({appointments});
}));
router.patch("/:id/status",allow("DOCTOR","PATIENT"),asyncHandler(async(req,res)=>{
  const ap=await Appointment.findById(req.params.id);
  if(!ap) return res.status(404).json({message:"Appointment not found."});
  const isDoctor=String(ap.doctor)===String(req.user._id), isPatient=String(ap.patient)===String(req.user._id);
  if(!isDoctor&&!isPatient) return res.status(403).json({message:"Not your appointment."});
  const {status,reason}=req.body;
  if(
    isDoctor &&
    status==="CONFIRMED" &&
    ap.status==="PENDING" &&
    ap.paymentStatus!=="PAID" &&
    !(ap.paymentStatus==="DEMO_PAID" &&
      String(process.env.DEMO_PAYMENTS_ENABLED).toLowerCase()==="true")
  )
    return res.status(400).json({message:"Payment must be completed before the doctor can confirm this appointment."});
  if(isDoctor && status==="CONFIRMED" && ap.status==="PENDING") ap.status="CONFIRMED";
  else if(isDoctor && status==="DECLINED" && ap.status==="PENDING" && reason) {ap.status="DECLINED";ap.declineReason=reason;}
  else if(isDoctor && status==="COMPLETED" && ap.status==="CONFIRMED") ap.status="COMPLETED";
  else if(isPatient && status==="CANCELLED" && ["PENDING","CONFIRMED"].includes(ap.status)) ap.status="CANCELLED";
  else return res.status(400).json({message:"This status change is not allowed."});
  await ap.save();
  await Notification.create({user:isDoctor?ap.patient:ap.doctor,title:"Appointment updated",message:`Appointment status: ${ap.status}`,type:"APPOINTMENT"});
  res.json({appointment:ap});
}));
export default router;
