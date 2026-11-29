import mongoose from 'mongoose';
import User from '../models/User';

async function main() {
  const uri = process.env.MONGO_URI;
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  if (!uri || !password || password.length < 10) {
    throw new Error('MONGO_URI and an ADMIN_PASSWORD of at least 10 characters are required');
  }

  await mongoose.connect(uri);
  try {
    const user = await User.findOne({ username });
    if (!user) throw new Error('The configured admin user does not exist');
    user.password = password;
    await user.save();
    console.log('Admin password updated');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
