import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['superadmin', 'manager'], default: 'manager' },
    isActive: { type: Boolean, default: true },
    lastLogin: Date,
  },
  { timestamps: true }
);

adminSchema.methods.toPublic = function () {
  return { id: String(this._id), name: this.name, email: this.email, role: this.role, lastLogin: this.lastLogin };
};

export default mongoose.model('Admin', adminSchema);
