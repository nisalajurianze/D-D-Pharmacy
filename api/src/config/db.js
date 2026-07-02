import mongoose from "mongoose";
import { env } from "./env.js";

mongoose.set("transactionAsyncLocalStorage", true);

export async function connectDatabase() {
  mongoose.set("strictQuery", true);
  
  const options = {
    autoIndex: env.NODE_ENV !== "production",
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    retryWrites: true,
    retryReads: true
  };
  
  try {
    await mongoose.connect(env.MONGODB_URI, options);
    console.log("MongoDB connected to cloud cluster");
    
    mongoose.connection.on("error", (error) => {
      console.error("MongoDB connection error:", error);
    });
    
    mongoose.connection.on("disconnected", () => {
      console.warn("MongoDB disconnected");
    });
  } catch (error) {
    console.error("Cloud MongoDB connection failed. Connection URI check or IP Whitelist needed.");
    
    if (env.NODE_ENV === "production") {
      console.error("Production mode: Local fallback blocked. Terminating process.");
      console.error("Cloud Connection Error:", error.message);
      process.exit(1);
    }

    console.log("Development/Test mode: Attempting to connect to local MongoDB fallback...");
    
    try {
      const fallbackUri = env.LOCAL_MONGODB_URI;
      await mongoose.connect(fallbackUri, options);
      console.log("MongoDB connected to configured local fallback");
    } catch (localError) {
      console.error("Local MongoDB connection also failed. Backend cannot start without a database.");
      console.error("Original Cloud Error:", error.message);
      console.error("Fallback Local Error:", localError.message);
      process.exit(1);
    }
  }
}
