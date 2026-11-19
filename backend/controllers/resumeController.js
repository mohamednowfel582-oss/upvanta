/**
 * VYLO Module 4: Resume Controller
 * Handles CRUD operations, multi-version snapshots, default resume selection,
 * version history, and strict user ownership verification (IDOR protection).
 */

const Resume = require('../models/Resume');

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
      summary,
      education,
      skills,
      experience,
      projects,
      certifications,
      achievements,
      languages,
      customSections,
      isDefault
    } = req.body || {};

    // Validate minimum required fields
    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Resume title is required.'
      });
    }

    if (!personalInfo || !personalInfo.fullName || !personalInfo.email) {
      return res.status(400).json({
        success: false,
        message: 'Personal information requires at least a full name and contact email.'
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

    // Build initial version snapshot
    const initialSnapshot = {
      version: 1,
      savedAt: new Date(),
      changeSummary: 'Initial resume creation',
      snapshot: {
        title: title.trim(),
        targetRole: targetRole || 'Software Engineer',
        personalInfo,
        summary: summary || '',
        education: education || [],
        skills: skills || [],
        experience: experience || [],
        projects: projects || [],
        certifications: certifications || [],
        achievements: achievements || [],
        languages: languages || []
      }
    };

    const resume = await Resume.create({
      userId: req.user._id,
      title: title.trim(),
      targetRole: targetRole ? targetRole.trim() : 'Software Engineer',
      isDefault: shouldBeDefault,
      version: 1,
      personalInfo: {
        fullName: personalInfo.fullName.trim(),
        email: personalInfo.email.trim().toLowerCase(),
        phone: personalInfo.phone ? personalInfo.phone.trim() : '',
        location: personalInfo.location ? personalInfo.location.trim() : '',
        linkedin: personalInfo.linkedin ? personalInfo.linkedin.trim() : '',
        github: personalInfo.github ? personalInfo.github.trim() : '',
        portfolio: personalInfo.portfolio ? personalInfo.portfolio.trim() : ''
      },
      summary: summary ? summary.trim() : '',
      education: Array.isArray(education) ? education : [],
      skills: skills || [],
      experience: Array.isArray(experience) ? experience : [],
      projects: Array.isArray(projects) ? projects : [],
      certifications: Array.isArray(certifications) ? certifications : [],
      achievements: Array.isArray(achievements) ? achievements : [],
      languages: Array.isArray(languages) ? languages : [],
      customSections: Array.isArray(customSections) ? customSections : [],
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
      message: 'Failed to create resume.',
      error: error.message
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
      summary,
      education,
      skills,
      experience,
      projects,
      certifications,
      achievements,
      languages,
      customSections,
      isDefault,
      changeSummary
    } = req.body || {};

    // Take snapshot of existing version before updating
    const snapshotEntry = {
      version: resume.version,
      savedAt: new Date(),
      changeSummary: changeSummary || `Update from version ${resume.version}`,
      snapshot: {
        title: resume.title,
        targetRole: resume.targetRole,
        personalInfo: resume.personalInfo,
        summary: resume.summary,
        education: resume.education,
        skills: resume.skills,
        experience: resume.experience,
        projects: resume.projects,
        certifications: resume.certifications,
        achievements: resume.achievements,
        languages: resume.languages
      }
    };

    if (!Array.isArray(resume.versionHistory)) {
      resume.versionHistory = [];
    }
    resume.versionHistory.push(snapshotEntry);

    // Increment version
    resume.version = (resume.version || 1) + 1;

    // Apply updates
    if (title) resume.title = title.trim();
    if (targetRole !== undefined) resume.targetRole = targetRole.trim();
    if (personalInfo) {
      resume.personalInfo = {
        ...resume.personalInfo,
        ...personalInfo
      };
    }
    if (summary !== undefined) resume.summary = summary.trim();
    if (education !== undefined) resume.education = Array.isArray(education) ? education : [];
    if (skills !== undefined) resume.skills = skills;
    if (experience !== undefined) resume.experience = Array.isArray(experience) ? experience : [];
    if (projects !== undefined) resume.projects = Array.isArray(projects) ? projects : [];
    if (certifications !== undefined) resume.certifications = Array.isArray(certifications) ? certifications : [];
    if (achievements !== undefined) resume.achievements = Array.isArray(achievements) ? achievements : [];
    if (languages !== undefined) resume.languages = Array.isArray(languages) ? languages : [];
    if (customSections !== undefined) resume.customSections = Array.isArray(customSections) ? customSections : [];

    // Handle default selection
    if (isDefault === true && !resume.isDefault) {
      if (Resume.updateMany) {
        await Resume.updateMany({ userId: req.user._id }, { isDefault: false });
      }
      resume.isDefault = true;
    }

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
      message: 'Failed to update resume.',
      error: error.message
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

    if (Resume.findByIdAndDelete) {
      await Resume.findByIdAndDelete(req.params.id);
    } else if (Resume.deleteOne) {
      await Resume.deleteOne({ _id: req.params.id });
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

    return res.status(200).json({
      success: true,
      currentVersion: resume.version,
      history: resume.versionHistory || []
    });
  } catch (error) {
    console.error('Error fetching resume history:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve resume version history.'
    });
  }
};
