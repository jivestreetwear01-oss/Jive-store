import { Router } from 'express';
import User from '../models/User.js';
import Address from '../models/Address.js';
import { protect } from '../middleware/auth.js';
import { checkId, validate, z } from '../middleware/validate.js';
import { ApiError, h } from '../utils/http.js';
import { comparePassword, hashPassword } from '../utils/tokens.js';

const router = Router();
router.use(protect);

export const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  line1: z.string().trim().min(3).max(160),
  line2: z.string().trim().max(160).optional().default(''),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code'),
  isDefault: z.boolean().optional().default(false),
});

router.patch(
  '/me',
  validate(z.object({ name: z.string().trim().min(2).max(80), phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number').or(z.literal('')) })),
  h(async (req, res) => {
    req.user.name = req.body.name;
    req.user.phone = req.body.phone;
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  })
);

router.post(
  '/me/password',
  validate(z.object({ currentPassword: z.string().max(72).optional().default(''), newPassword: z.string().min(8).max(72).regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number') })),
  h(async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    // Google-only accounts have no password yet and may set one directly.
    if (user.passwordHash && !(await comparePassword(req.body.currentPassword, user.passwordHash))) throw new ApiError(400, 'Current password is incorrect');
    user.passwordHash = await hashPassword(req.body.newPassword);
    await user.save();
    res.json({ message: 'Password updated' });
  })
);

router.get('/me/addresses', h(async (req, res) => res.json({ addresses: await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 }) })));

router.post(
  '/me/addresses',
  validate(addressSchema),
  h(async (req, res) => {
    const count = await Address.countDocuments({ user: req.user._id });
    if (count >= 10) throw new ApiError(400, 'You can save up to 10 addresses');
    const isDefault = req.body.isDefault || count === 0;
    if (isDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
    const address = await Address.create({ ...req.body, isDefault, user: req.user._id });
    res.status(201).json({ address });
  })
);

router.put(
  '/me/addresses/:id',
  checkId(),
  validate(addressSchema),
  h(async (req, res) => {
    const address = await Address.findOne({ _id: req.params.id, user: req.user._id });
    if (!address) throw new ApiError(404, 'Address not found');
    if (req.body.isDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
    Object.assign(address, req.body);
    await address.save();
    res.json({ address });
  })
);

router.delete(
  '/me/addresses/:id',
  checkId(),
  h(async (req, res) => {
    const address = await Address.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!address) throw new ApiError(404, 'Address not found');
    if (address.isDefault) await Address.findOneAndUpdate({ user: req.user._id }, { isDefault: true }, { sort: { createdAt: -1 } });
    res.json({ message: 'Address removed' });
  })
);

export default router;
