/**
 * VYLO Module 4: Resume Controller
 * Handles CRUD operations, multi-version snapshots, default resume selection,
 * version history, and strict user ownership verification (IDOR protection).
 */

const mongoose = require('mongoose');
const Resume = require('../models/Resume');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_TEMPLATES = ['classic', 'modern', 'minimal'];
const ALLOWED_FONTS = ['helvetica', 'times', 'courier'];

function normalizeCustomization(raw = {}) {
  const tpl = raw && ALLOWED_TEMPLATES.includes(raw.template) ? raw.template : 'classic';
  const font = raw && ALLOWED_FONTS.includes(raw.font) ? raw.font : 'helvetica';
  const color = raw && /^#[0-9a-fA-F]{6}$/.test(String(raw.accentColor || '')) ? raw.accentColor : '#1769E0';
  return { template: tpl, font, accentColor: color };
}

function buildSnapshotPayload(data = {}) {
  return {
    title: data.title ? String(data.title).trim() : 'My Professional Resume',
    targetRole: data.targetRole ? String(data.targetRole).trim() : 'Software Engineer',
    personalInfo: data.personalInfo || {},
    careerObjective: data.careerObjective ? String(data.careerObjective).trim() : '',
    summary: data.summary ? String(data.summary).trim() : '',
    education: Array.isArray(data.education) ? data.education : [],
    skills: data.skills || [],
    experience: Array.isArray(data.experience) ? data.experience : [],
    internships: Array.isArray(data.internships) ? data.internships : [],
    projects: Array.isArray(data.projects) ? data.projects : [],
    certifications: Array.isArray(data.certifications) ? data.certifications : [],
    achievements: Array.isArray(data.achievements) ? data.achievements : [],
    languages: Array.isArray(data.languages) ? data.languages : [],
    references: Array.isArray(data.references) ? data.references : [],
    customSections: Array.isArray(data.customSections) ? data.customSections : [],
    customization: normalizeCustomization(data.customization)
  };
}

/**
 * 1. Create a new resume
 * @route POST /api/resumes
 */
exports.createResume = async (req, res) => {
  try {
    const {
      title,
      targetRole,
      personalInfo,
      careerObjective,
      summary,
      education,
      skills,
      experience,
      internships,
      projects,
      certifications,
      achievements,
      languages,
      references,
      customSections,
      customization,
      isDefault
    } = req.body || {};

    // Validate minimum required fields
    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Resume title is required.'
      });
    }

    if (!personalInfo || !personalInfo.fullName || !personalInfo.fullName.trim() || !personalInfo.email || !personalInfo.email.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Personal information requires at least a full name and contact email.'
      });
    }

    if (!EMAIL_REGEX.test(personalInfo.email.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid contact email address.'
      });
    }

    // Check if user currently has any resumes
    let userResumeCount = 0;
    if (Resume.countDocuments) {
      userResumeCount = await Resume.countDocuments({ userId: req.user._id });
    } else if (Resume.find) {
      const existing = await Resume.find({ userId: req.user._id });
      userResumeCount = existing ? existing.length : 0;
    }

    // If marked default OR if it's the user's first resume, make it default
    const shouldBeDefault = isDefault === true || userResumeCount === 0;

    if (shouldBeDefault && userResumeCount > 0) {
      // Unset default on existing resumes
      if (Resume.updateMany) {
        await Resume.updateMany({ userId: req.user._id }, { isDefault: false });
      }
    }

    const normalizedPersonalInfo = {
      fullName: personalInfo.fullName.trim(),
      email: personalInfo.email.trim().toLowerCase(),
      phone: personalInfo.phone ? personalInfo.phone.trim() : '',
      location: personalInfo.location ? personalInfo.location.trim() : '',
      linkedin: personalInfo.linkedin ? personalInfo.linkedin.trim() : '',
      github: personalInfo.github ? personalInfo.github.trim() : '',
      portfolio: personalInfo.portfolio ? personalInfo.portfolio.trim() : '',
      profilePhoto: personalInfo.profilePhoto ? String(personalInfo.profilePhoto).trim() : '',
      socialLinks: Array.isArray(personalInfo.socialLinks) ? personalInfo.socialLinks : []
    };
    const normalizedCustomization = normalizeCustomization(customization);

    // Build initial version snapshot (including customSections, internships, references, objective, customization)
    const initialSnapshot = {
      version: 1,
      savedAt: new Date(),
      changeSummary: 'Initial resume creation',
      snapshot: buildSnapshotPayload({
        title: title.trim(),
        targetRole: targetRole ? targetRole.trim() : 'Software Engineer',
        personalInfo: normalizedPersonalInfo,
        careerObjective: careerObjective ? careerObjective.trim() : '',
        summary: summary ? summary.trim() : '',
        education,
        skills,
        experience,
        internships,
        projects,
        certifications,
        achievements,
        languages,
        references,
        customSections,
        customization: normalizedCustomization
      })
    };

    const resume = await Resume.create({
      userId: req.user._id,
      title: title.trim(),
      targetRole: targetRole ? targetRole.trim() : 'Software Engineer',
      isDefault: shouldBeDefault,
      version: 1,
      personalInfo: normalizedPersonalInfo,
      careerObjective: careerObjective ? careerObjective.trim() : '',
      summary: summary ? summary.trim() : '',
      education: Array.isArray(education) ? education : [],
      skills: skills || [],
      experience: Array.isArray(experience) ? experience : [],
      internships: Array.isArray(internships) ? internships : [],
      projects: Array.isArray(projects) ? projects : [],
      certifications: Array.isArray(certifications) ? certifications : [],
      achievements: Array.isArray(achievements) ? achievements : [],
      languages: Array.isArray(languages) ? languages : [],
      references: Array.isArray(references) ? references : [],
      customSections: Array.isArray(customSections) ? customSections : [],
      customization: normalizedCustomization,
      versionHistory: [initialSnapshot]
    });

    return res.status(201).json({
      success: true,
      message: 'Resume created successfully.',
      resume
    });
  } catch (error) {
    console.error('Error creating resume:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create resume.'
    });
  }
};

/**
 * 2. Get all resumes for current user
 * @route GET /api/resumes
 */
exports.getResumes = async (req, res) => {
  try {
    let resumes = [];
    if (Resume.find) {
      const q = Resume.find({ userId: req.user._id });
      if (q.sort) q.sort({ isDefault: -1, updatedAt: -1 });
      resumes = await q;
    }

    return res.status(200).json({
      success: true,
      count: resumes.length,
      resumes
    });
  } catch (error) {
    console.error('Error fetching resumes:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve resumes.'
    });
  }
};

/**
 * 3. Get single resume by ID (with strict ownership check)
 * @route GET /api/resumes/:id
 */
exports.getResumeById = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Strict ownership verification (IDOR protection)
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    return res.status(200).json({
      success: true,
      resume
    });
  } catch (error) {
    console.error('Error fetching resume by id:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve resume.'
    });
  }
};

/**
 * 4. Update resume & record version history snapshot
 * @route PUT /api/resumes/:id
 */
exports.updateResume = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const {
      title,
      targetRole,
      personalInfo,
      careerObjective,
      summary,
      education,
      skills,
      experience,
      internships,
      projects,
      certifications,
      achievements,
      languages,
      references,
      customSections,
      customization,
      isDefault,
      changeSummary
    } = req.body || {};

    // Validate fields if explicitly provided
    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Resume title cannot be empty.'
      });
    }
    if (personalInfo) {
      if (personalInfo.fullName !== undefined && !String(personalInfo.fullName).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Candidate full name cannot be empty.'
        });
      }
      if (personalInfo.email !== undefined) {
        const trimmedEmail = String(personalInfo.email).trim();
        if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
          return res.status(400).json({
            success: false,
            message: 'Please provide a valid contact email address.'
          });
        }
      }
    }

    if (!Array.isArray(resume.versionHistory)) {
      resume.versionHistory = [];
    }

    // Ensure current version has a preserved snapshot before incrementing
    const previousVersion = resume.version || 1;
    const hasPrevSnapshot = resume.versionHistory.some((vh) => vh.version === previousVersion);
    if (!hasPrevSnapshot) {
      resume.versionHistory.push({
        version: previousVersion,
        savedAt: resume.updatedAt || resume.createdAt || new Date(),
        changeSummary: previousVersion === 1 ? 'Initial resume creation' : `Snapshot for version ${previousVersion}`,
        snapshot: buildSnapshotPayload(resume)
      });
    }

    // Increment version
    resume.version = previousVersion + 1;

    // Apply updates
    if (title !== undefined) resume.title = String(title).trim();
    if (targetRole !== undefined) resume.targetRole = String(targetRole).trim();
    if (personalInfo) {
      resume.personalInfo = {
        ...resume.personalInfo,
        ...personalInfo,
        fullName: personalInfo.fullName !== undefined ? String(personalInfo.fullName).trim() : resume.personalInfo.fullName,
        email: personalInfo.email !== undefined ? String(personalInfo.email).trim().toLowerCase() : resume.personalInfo.email
      };
    }
    if (careerObjective !== undefined) resume.careerObjective = String(careerObjective).trim();
    if (summary !== undefined) resume.summary = String(summary).trim();
    if (education !== undefined) resume.education = Array.isArray(education) ? education : [];
    if (skills !== undefined) resume.skills = skills;
    if (experience !== undefined) resume.experience = Array.isArray(experience) ? experience : [];
    if (internships !== undefined) resume.internships = Array.isArray(internships) ? internships : [];
    if (projects !== undefined) resume.projects = Array.isArray(projects) ? projects : [];
    if (certifications !== undefined) resume.certifications = Array.isArray(certifications) ? certifications : [];
    if (achievements !== undefined) resume.achievements = Array.isArray(achievements) ? achievements : [];
    if (languages !== undefined) resume.languages = Array.isArray(languages) ? languages : [];
    if (references !== undefined) resume.references = Array.isArray(references) ? references : [];
    if (customSections !== undefined) resume.customSections = Array.isArray(customSections) ? customSections : [];
    if (customization !== undefined) resume.customization = normalizeCustomization(customization);

    // Handle default selection
    if (isDefault === true && !resume.isDefault) {
      if (Resume.updateMany) {
        await Resume.updateMany({ userId: req.user._id }, { isDefault: false });
      }
      resume.isDefault = true;
    }

    // Record snapshot for the newly saved version
    resume.versionHistory.push({
      version: resume.version,
      savedAt: new Date(),
      changeSummary: changeSummary && String(changeSummary).trim()
        ? String(changeSummary).trim()
        : `Updated to version ${resume.version}`,
      snapshot: buildSnapshotPayload(resume)
    });

    // Version security: incrementing version requires a separate ₹50 payment for the new version
    resume.paidDownloadActive = Array.isArray(resume.paidVersions) && resume.paidVersions.includes(resume.version);
    resume.paidPaymentId = null;

    if (typeof resume.save === 'function') {
      await resume.save();
    } else if (Resume.findByIdAndUpdate) {
      await Resume.findByIdAndUpdate(resume._id, resume);
    }

    return res.status(200).json({
      success: true,
      message: 'Resume updated successfully.',
      resume
    });
  } catch (error) {
    console.error('Error updating resume:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update resume.'
    });
  }
};

/**
 * 5. Delete resume
 * @route DELETE /api/resumes/:id
 */
exports.deleteResume = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const wasDefault = Boolean(resume.isDefault);

    if (Resume.findByIdAndDelete) {
      await Resume.findByIdAndDelete(req.params.id);
    } else if (Resume.deleteOne) {
      await Resume.deleteOne({ _id: req.params.id });
    }

    // If the deleted resume was the default, promote the most recently updated remaining resume
    if (wasDefault && Resume.find) {
      const q = Resume.find({ userId: req.user._id });
      if (q.sort) q.sort({ updatedAt: -1 });
      const remaining = await q;
      if (Array.isArray(remaining) && remaining.length > 0) {
        const nextDefault = remaining[0];
        nextDefault.isDefault = true;
        if (typeof nextDefault.save === 'function') {
          await nextDefault.save();
        } else if (Resume.findByIdAndUpdate) {
          await Resume.findByIdAndUpdate(nextDefault._id, { isDefault: true });
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Resume deleted successfully.'
    });
  } catch (error) {
    console.error('Error deleting resume:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete resume.'
    });
  }
};

/**
 * 6. Set resume as default
 * @route PUT /api/resumes/:id/default
 */
exports.setDefaultResume = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    // Unset isDefault on other resumes of this user
    if (Resume.updateMany) {
      await Resume.updateMany({ userId: req.user._id }, { isDefault: false });
    }

    resume.isDefault = true;
    if (typeof resume.save === 'function') {
      await resume.save();
    } else if (Resume.findByIdAndUpdate) {
      await Resume.findByIdAndUpdate(resume._id, { isDefault: true });
    }

    return res.status(200).json({
      success: true,
      message: 'Resume set as default successfully.',
      resume
    });
  } catch (error) {
    console.error('Error setting default resume:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to set default resume.'
    });
  }
};

/**
 * 7. Get version history of resume
 * @route GET /api/resumes/:id/history
 */
exports.getResumeHistory = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const rawHistory = Array.isArray(resume.versionHistory) ? resume.versionHistory : [];
    // Deduplicate legacy duplicate version entries (preserving the earliest snapshot per version)
    const seenVersions = new Set();
    const cleanHistory = [];
    for (const entry of rawHistory) {
      if (entry && entry.version && !seenVersions.has(entry.version)) {
        seenVersions.add(entry.version);
        cleanHistory.push(entry);
      }
    }
    // Ensure active current version always appears in version history
    const currentVer = resume.version || 1;
    if (!seenVersions.has(currentVer)) {
      cleanHistory.push({
        version: currentVer,
        savedAt: resume.updatedAt || resume.createdAt || new Date(),
        changeSummary: currentVer === 1 ? 'Initial resume creation' : `Current active version ${currentVer}`,
        snapshot: buildSnapshotPayload(resume)
      });
    }

    return res.status(200).json({
      success: true,
      currentVersion: resume.version,
      history: cleanHistory
    });
  } catch (error) {
    console.error('Error fetching resume history:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve resume version history.'
    });
  }
};
