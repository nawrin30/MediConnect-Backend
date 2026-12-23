import { Router } from "express";
import { auth, allow } from "../middleware/auth.js";
import { User, DoctorProfile, Appointment, Payment } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
const router=Router();
router.get("/:role",auth,asyncHandler(async(req,res)=>{
  const role=String(req.params.role).toUpperCase();
  if(role!==req.user.role) return res.status(403).json({message:"Dashboard role mismatch."});
  let stats={};
  if(role==="PATIENT"){
    const [upcoming,total,doctors,paid]=await Promise.all([
      Appointment.countDocuments({patient:req.user._id,startsAt:{$gte:new Date()},status:{$in:["PENDING","CONFIRMED"]}}),
      Appointment.countDocuments({patient:req.user._id}),
      DoctorProfile.countDocuments({verificationStatus:"APPROVED",active:true}),
      Payment.aggregate([{$match:{patient:req.user._id,status:"PAID"}},{$group:{_id:null,total:{$sum:"$amount"}}}])
    ]);
    stats={upcomingAppointments:upcoming,totalAppointments:total,totalDoctors:doctors,totalPaid:paid[0]?.total||0};
  } else if(role==="DOCTOR"){
    const [total,today,pending,completed]=await Promise.all([
      Appointment.countDocuments({doctor:req.user._id}),Appointment.countDocuments({doctor:req.user._id,startsAt:{$gte:new Date(new Date().setHours(0,0,0,0)),$lt:new Date(new Date().setHours(24,0,0,0))}}),
      Appointment.countDocuments({doctor:req.user._id,status:"PENDING"}),Appointment.countDocuments({doctor:req.user._id,status:"COMPLETED"})
    ]);
    stats={totalAppointments:total,todaysAppointments:today,pendingRequests:pending,completedAppointments:completed};
  } else if(role==="ADMIN"){
    const [users,patients,doctors,pending,totalAppointments,completed,revenue]=await Promise.all([
      User.countDocuments(),User.countDocuments({role:"PATIENT"}),User.countDocuments({role:"DOCTOR"}),
      DoctorProfile.countDocuments({verificationStatus:"PENDING"}),Appointment.countDocuments(),
      Appointment.countDocuments({status:"COMPLETED"}),Payment.aggregate([{$match:{status:"PAID"}},{$group:{_id:null,total:{$sum:"$amount"}}}])
    ]);
    stats={totalUsers:users,totalPatients:patients,totalDoctors:doctors,pendingDoctorApprovals:pending,totalAppointments,completedAppointments:completed,totalRevenue:revenue[0]?.total||0};
  } else return res.status(400).json({message:"Unknown dashboard."});
  res.json({stats});
}));
export default router;
