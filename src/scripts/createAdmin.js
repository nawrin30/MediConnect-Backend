import dotenv from "dotenv";dotenv.config();
import mongoose from "mongoose";import bcrypt from "bcryptjs";import {User} from "../models/index.js";
const arg=k=>{const i=process.argv.indexOf(`--${k}`);return i>=0?process.argv[i+1]:null};
const name=arg("name"),email=arg("email"),password=arg("password");
if(!name||!email||!password||password.length<12){console.error("Usage: npm run create-admin -- --name NAME --email EMAIL --password MINIMUM12CHARS");process.exit(1);}
await mongoose.connect(process.env.MONGODB_URI);
const exists=await User.findOne({email:email.toLowerCase()});
if(exists){console.error("An account already exists for this email.");process.exit(1);}
await User.create({name,email,passwordHash:await bcrypt.hash(password,12),role:"ADMIN"});
console.log("Admin account created. Keep the credentials private.");
await mongoose.disconnect();
