import { Router } from "express";
import { auth, allow } from "../middleware/auth.js";
import { AIConversation } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
const router=Router();
const safety="I’m MediMate AI, an informational assistant—not a doctor. I can share general health information, but I can’t diagnose conditions or prescribe medication. If symptoms feel severe or urgent, seek local emergency medical care.";
router.post("/chat",auth,allow("PATIENT"),asyncHandler(async(req,res)=>{
  const message=String(req.body.message||"").trim();
  if(!message || message.length>3000) return res.status(400).json({message:"Enter a message under 3000 characters."});
  let reply;
  if(process.env.GEMINI_API_KEY){
    try{
      const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL||"gemini-2.0-flash"}:generateContent?key=${process.env.GEMINI_API_KEY}`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({systemInstruction:{parts:[{text:"You are MediMate AI. Provide general educational health information only. Never diagnose, prescribe drugs or dosages, or claim to be a clinician. Encourage professional evaluation and emergency care for urgent symptoms. Protect privacy."}]},contents:[{role:"user",parts:[{text:message}]}]})
      });
      const data=await response.json();
      reply=data.candidates?.[0]?.content?.parts?.map(p=>p.text).join("")||safety;
    }catch{reply="I’m unable to reach the AI service right now. Please try again later. "+safety;}
  }else reply="AI service is not configured yet. Add GEMINI_API_KEY to backend/.env to enable MediMate AI. "+safety;
  const conversation=await AIConversation.create({user:req.user._id,title:message.slice(0,60),messages:[{role:"user",content:message},{role:"assistant",content:reply}]});
  res.json({reply,conversationId:conversation._id});
}));
router.get("/conversations",auth,asyncHandler(async(req,res)=>{
  const items=await AIConversation.find({user:req.user._id}).select("title updatedAt").sort({updatedAt:-1}).limit(30);
  res.json({conversations:items});
}));
router.delete("/conversations/:id",auth,asyncHandler(async(req,res)=>{
  const result=await AIConversation.deleteOne({_id:req.params.id,user:req.user._id});
  res.json({deleted:result.deletedCount===1});
}));
export default router;
