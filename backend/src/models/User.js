import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Invalid email'] },
    phone: { type: String, trim: true, default: '' },
    passwordHash: { type: String, select: false },
    googleId: { type: String, index: true, sparse: true },
    avatar: { type: String, default: '' },
    isVerified: { type: Boolean, default: false },
    isBlocked: { type: Boolean, default: false },
    otpHash: { type: String, select: false },
    otpExpires: { type: Date, select: false },
    otpPurpose: { type: String, enum: ['verify', 'reset', null], default: null, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function () {
  return { id: String(this._id), name: this.name, email: this.email, phone: this.phone, avatar: this.avatar, isVerified: this.isVerified, createdAt: this.createdAt };
};

export default mongoose.model('User', userSchema);
