/**
 * VYLO Module 4: Resume Model
 * Structured, ATS-friendly schema supporting multiple versions, default resume selection,
 * version history snapshots, and granular professional sections.
 */

const mongoose = require('mongoose');

const educationSchema = new mongoose.Schema(
  {
    institution: { type: String, required: [true, 'Institution name is required'], trim: true },
    degree: { type: String, required: [true, 'Degree is required'], trim: true },
    fieldOfStudy: { type: String, trim: true },
    startDate: { type: String, trim: true },
    endDate: { type: String, trim: true },
    current: { type: Boolean, default: false },
    grade: { type: String, trim: true },
    location: { type: String, trim: true },
    highlights: [{ type: String, trim: true }]
  },
  { _id: true }
);

const experienceSchema = new mongoose.Schema(
  {
    company: { type: String, required: [true, 'Company name is required'], trim: true },
    role: { type: String, required: [true, 'Role/Title is required'], trim: true },
    location: { type: String, trim: true },
    startDate: { type: String, trim: true },
    endDate: { type: String, trim: true },
    current: { type: Boolean, default: false },
    description: { type: String, trim: true },
    highlights: [{ type: String, trim: true }]
  },
  { _id: true }
);

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Project title is required'], trim: true },
    description: { type: String, trim: true },
    technologies: [{ type: String, trim: true }],
    link: { type: String, trim: true },
    githubLink: { type: String, trim: true },
    highlights: [{ type: String, trim: true }]
  },
  { _id: true }
);

const certificationSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Certification name is required'], trim: true },
    issuer: { type: String, trim: true },
    issueDate: { type: String, trim: true },
    expiryDate: { type: String, trim: true },
    credentialId: { type: String, trim: true },
    credentialUrl: { type: String, trim: true }
  },
  { _id: true }
);

const achievementSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Achievement title is required'], trim: true },
    issuer: { type: String, trim: true },
    date: { type: String, trim: true },
    description: { type: String, trim: true }
  },
  { _id: true }
);

const languageSchema = new mongoose.Schema(
  {
    language: { type: String, required: true, trim: true },
    proficiency: { type: String, trim: true, default: 'Professional' }
  },
  { _id: true }
);

const customSectionSchema = new mongoose.Schema(
  {
    heading: { type: String, required: true, trim: true },
    items: [{ type: String, trim: true }],
    content: { type: String, trim: true }
  },
  { _id: true }
);

const referenceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    designation: { type: String, trim: true, default: '' },
    organization: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    relationship: { type: String, trim: true, default: '' }
  },
  { _id: true }
);

const socialLinkSchema = new mongoose.Schema(
  {
    platform: { type: String, trim: true, default: 'Link' },
    url: { type: String, trim: true, default: '' }
  },
  { _id: false }
);

const versionSnapshotSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    savedAt: { type: Date, default: Date.now },
    changeSummary: { type: String, default: 'Updated resume details' },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true }
  },
  { _id: true }
);

const resumeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    title: {
      type: String,
      required: [true, 'Resume title is required'],
      trim: true,
      maxlength: 120,
      default: 'My Professional Resume'
    },
    targetRole: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Software Engineer'
    },
    isDefault: {
      type: Boolean,
      default: false,
      index: true
    },
    version: {
      type: Number,
      default: 1,
      min: 1
    },
    personalInfo: {
      fullName: { type: String, required: [true, 'Full name is required'], trim: true },
      email: { type: String, required: [true, 'Contact email is required'], trim: true, lowercase: true },
      phone: { type: String, trim: true, default: '' },
      location: { type: String, trim: true, default: '' },
      linkedin: { type: String, trim: true, default: '' },
      github: { type: String, trim: true, default: '' },
      portfolio: { type: String, trim: true, default: '' },
      profilePhoto: { type: String, default: '' },
      socialLinks: [socialLinkSchema]
    },
    careerObjective: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    education: [educationSchema],
    skills: {
      type: mongoose.Schema.Types.Mixed,
      default: () => []
    },
    experience: [experienceSchema],
    internships: [experienceSchema],
    projects: [projectSchema],
    certifications: [certificationSchema],
    achievements: [achievementSchema],
    languages: [languageSchema],
    references: [referenceSchema],
    customSections: [customSectionSchema],
    customization: {
      template: { type: String, enum: ['classic', 'modern', 'minimal'], default: 'classic' },
      font: { type: String, enum: ['helvetica', 'times', 'courier'], default: 'helvetica' },
      accentColor: { type: String, default: '#1769E0' }
    },
    versionHistory: [versionSnapshotSchema],
    paidDownloadActive: {
      type: Boolean,
      default: false
    },
    paidVersions: [{
      type: Number
    }],
    paidPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResumePayment',
      default: null
    }
  },
  {
    timestamps: true
  }
);

resumeSchema.index({ userId: 1, isDefault: 1 });
resumeSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Resume', resumeSchema);
