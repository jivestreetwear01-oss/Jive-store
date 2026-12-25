import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    // Sign-in email. Missing (not empty) for customers who signed up with their mobile number.
    email: { type: String, required: [function () { return !this.verifiedPhone; }, 'Email is required'], lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Invalid email'] },
    phone: { type: String, trim: true, default: '' }, // contact number typed by the customer, not verified
    // Mobile number proved with a code; used to sign in.
    verifiedPhone: { type: String },
    // Where to send order emails for mobile-number accounts. Not verified, so it must never be used to sign in.
    contactEmail: { type: String, lowercase: true, trim: true },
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

userSchema.index({ email: 1 }, { unique: true, sparse: true, name: 'email_unique_sparse' });
userSchema.index({ verifiedPhone: 1 }, { unique: true, sparse: true, name: 'verifiedPhone_unique_sparse' });

/** Address for order emails, whichever way the customer signed up. */
userSchema.virtual('mailTo').get(function () {
  return this.email || this.contactEmail || '';
});

userSchema.methods.toPublic = function () {
  return { id: String(this._id), name: this.name, email: this.mailTo, emailLogin: !!this.email, phone: this.phone, avatar: this.avatar, isVerified: this.isVerified, createdAt: this.createdAt };
};

const User = mongoose.model('User', userSchema);
export default User;

/**
 * The first version of the email index allowed only one account without an email. Once the new sparse
 * index is in place, remove the old one so several customers can sign up with just a mobile number.
 */
export async function upgradeUserIndexes() {
  await User.init();
  const old = (await User.collection.indexes()).find((i) => i.name === 'email_1');
  if (old && !old.sparse) {
    await User.collection.dropIndex('email_1');
    console.log('Replaced the old email index');
  }
}
