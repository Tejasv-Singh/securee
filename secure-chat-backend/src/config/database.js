const connectDB = async () => {
  console.log("[Demo Mode] Bypassing MongoDB Connection for rapid A2A demonstration.");
  return true;
};

module.exports = connectDB;