import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  verified: { type: Boolean, default: false },
  verifyHash: String,
  verifyExpires: Date,
  sessionVersion: { type: Number, default: 0 },
  publicAlias: { type: String, unique: true, sparse: true },
  communityVisible: { type: Boolean, default: true },
  mutationVersion: { type: Number, default: 0 },
  topics: [String],
  monthGoal: String,
  vision: String,
  reflections: { type: Map, of: String },
  planImports: { type: Map, of: new Schema({
    importedAt: Date, taskCount: Number, categoryCount: Number,
  }, { _id: false }) },
  milestones: { m3: String, m6: String, m9: String, m12: String },
  startMonth: String,              // "2027-01", set on first plan import
  holidays: [String],              // dates used as day off
  rewardSeen: [Number],
  seen: [Number],                  // milestone popups already closed
}));

const taskSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  date: String,
  topic: String,
  title: String,
  minutes: Number,
  done: { type: Boolean, default: false },
});
taskSchema.index({ user: 1, date: 1 });
export const Task = model('Task', taskSchema);
