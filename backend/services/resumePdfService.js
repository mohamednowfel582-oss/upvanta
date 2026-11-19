/**
 * VYLO Module 4: ATS Resume PDF Generation Service
 * Generates standards-compliant, professional, ATS-optimized PDF 1.4 documents
 * using pure Node.js Buffer manipulation without external binaries or network dependencies.
 */

/**
 * Escapes characters for PDF literal strings (parantheses and backslashes)
 */
function escapePdfText(str) {
  if (!str) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[\r\n\t]/g, ' ');
}

/**
 * Wraps text to fit approximately within maxChars per line
 */
function wrapText(text, maxChars = 85) {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines = [];
  let currentLine = '';

  for (const word of words) {
    if ((currentLine + ' ' + word).trim().length <= maxChars) {
      currentLine = (currentLine + ' ' + word).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

/**
 * Generates an ATS-compliant, single/multi-section PDF 1.4 document
 * @param {object} resume - Resume document
 * @param {object} [options]
 * @returns {Buffer} PDF binary buffer
 */
function generateATSResumePDF(resume, options = {}) {
  const pInfo = resume.personalInfo || {};
  const fullName = pInfo.fullName || 'Candidate Name';
  const targetRole = resume.targetRole || resume.title || '';

  // Stream commands collector
  const streamCommands = [];

  // Start text object
  streamCommands.push('BT');

  let currentY = 750;
  const leftX = 50;

  // Helper to print text at coordinate
  const printText = (font, size, x, y, text) => {
    streamCommands.push(`/${font} ${size} Tf`);
    streamCommands.push(`${x} ${y} Td`);
    streamCommands.push(`(${escapePdfText(text)}) Tj`);
    // Reset relative coordinate system back to origin for predictable positioning
    streamCommands.push(`-${x} -${y} Td`);
  };

  // Helper for section headings
  const printSectionHeader = (title) => {
    currentY -= 18;
    printText('F2', 11, leftX, currentY, title.toUpperCase());
    currentY -= 4;
    // Draw horizontal line under section
    streamCommands.push('ET');
    streamCommands.push(`0.5 w 0.2 0.2 0.2 RG ${leftX} ${currentY} m 562 ${currentY} l S`);
    streamCommands.push('BT');
    currentY -= 12;
  };

  // 1. Header: Full Name
  printText('F2', 18, leftX, currentY, fullName);
  currentY -= 16;

  // Target Role
  if (targetRole) {
    printText('F1', 11, leftX, currentY, targetRole);
    currentY -= 14;
  }

  // Contact Details Line
  const contactParts = [];
  if (pInfo.email) contactParts.push(pInfo.email);
  if (pInfo.phone) contactParts.push(pInfo.phone);
  if (pInfo.location) contactParts.push(pInfo.location);
  if (pInfo.linkedin) contactParts.push(pInfo.linkedin.replace(/^https?:\/\/(www\.)?/, ''));
  if (pInfo.github) contactParts.push(pInfo.github.replace(/^https?:\/\/(www\.)?/, ''));
  if (pInfo.portfolio) contactParts.push(pInfo.portfolio.replace(/^https?:\/\/(www\.)?/, ''));

  const contactLine = contactParts.join(' | ');
  if (contactLine) {
    printText('F1', 8.5, leftX, currentY, contactLine);
    currentY -= 10;
  }

  // 2. Professional Summary
  if (resume.summary && resume.summary.trim()) {
    printSectionHeader('Professional Summary');
    const summaryLines = wrapText(resume.summary.trim(), 90);
    for (const line of summaryLines) {
      if (currentY < 70) break;
      printText('F1', 9, leftX, currentY, line);
      currentY -= 12;
    }
  }

  // 3. Technical Skills
  if (resume.skills) {
    let skillsList = [];
    if (Array.isArray(resume.skills)) {
      skillsList = resume.skills;
    } else if (typeof resume.skills === 'object') {
      skillsList = Object.entries(resume.skills).map(([cat, list]) => {
        const items = Array.isArray(list) ? list.join(', ') : String(list);
        return `${cat}: ${items}`;
      });
    }

    if (skillsList.length > 0) {
      printSectionHeader('Technical Skills');
      for (const skillItem of skillsList) {
        if (currentY < 70) break;
        let lineText = '';
        if (typeof skillItem === 'string') {
          lineText = `• ${skillItem}`;
        } else if (skillItem.category && skillItem.items) {
          const itemsStr = Array.isArray(skillItem.items) ? skillItem.items.join(', ') : skillItem.items;
          lineText = `• ${skillItem.category}: ${itemsStr}`;
        } else if (skillItem.name) {
          lineText = `• ${skillItem.name}`;
        }

        if (lineText) {
          const wrapped = wrapText(lineText, 88);
          for (const wLine of wrapped) {
            printText('F1', 9, leftX, currentY, wLine);
            currentY -= 12;
          }
        }
      }
    }
  }

  // 4. Experience & Internships
  if (Array.isArray(resume.experience) && resume.experience.length > 0) {
    printSectionHeader('Work Experience & Internships');
    for (const exp of resume.experience) {
      if (currentY < 80) break;
      const roleCompany = `${exp.role || 'Role'} | ${exp.company || 'Company'}`;
      const dateLoc = `${exp.startDate || ''} - ${exp.current ? 'Present' : exp.endDate || ''}${exp.location ? ' | ' + exp.location : ''}`;

      printText('F2', 9.5, leftX, currentY, roleCompany);
      printText('F1', 8.5, 380, currentY, dateLoc);
      currentY -= 13;

      if (exp.description) {
        const descLines = wrapText(exp.description, 88);
        for (const dl of descLines) {
          if (currentY < 60) break;
          printText('F1', 8.5, leftX + 10, currentY, `• ${dl}`);
          currentY -= 11;
        }
      }

      if (Array.isArray(exp.highlights)) {
        for (const hl of exp.highlights) {
          if (currentY < 60) break;
          const hmLines = wrapText(hl, 85);
          for (const hlLine of hmLines) {
            printText('F1', 8.5, leftX + 10, currentY, `• ${hlLine}`);
            currentY -= 11;
          }
        }
      }
      currentY -= 4;
    }
  }

  // 5. Projects
  if (Array.isArray(resume.projects) && resume.projects.length > 0) {
    printSectionHeader('Key Projects');
    for (const proj of resume.projects) {
      if (currentY < 80) break;
      const techs = Array.isArray(proj.technologies) ? ` (${proj.technologies.join(', ')})` : '';
      const projTitle = `${proj.title || 'Project'}${techs}`;
      const projLink = proj.link || proj.githubLink || '';

      printText('F2', 9.5, leftX, currentY, projTitle);
      if (projLink) {
        printText('F1', 8, 420, currentY, projLink.replace(/^https?:\/\//, '').slice(0, 30));
      }
      currentY -= 13;

      if (proj.description) {
        const pLines = wrapText(proj.description, 88);
        for (const pl of pLines) {
          if (currentY < 60) break;
          printText('F1', 8.5, leftX + 10, currentY, `• ${pl}`);
          currentY -= 11;
        }
      }

      if (Array.isArray(proj.highlights)) {
        for (const ph of proj.highlights) {
          if (currentY < 60) break;
          printText('F1', 8.5, leftX + 10, currentY, `• ${ph}`);
          currentY -= 11;
        }
      }
      currentY -= 4;
    }
  }

  // 6. Education
  if (Array.isArray(resume.education) && resume.education.length > 0) {
    printSectionHeader('Education');
    for (const edu of resume.education) {
      if (currentY < 70) break;
      const degreeStudy = `${edu.degree || 'Degree'}${edu.fieldOfStudy ? ' in ' + edu.fieldOfStudy : ''}`;
      const dates = `${edu.startDate || ''} - ${edu.current ? 'Present' : edu.endDate || ''}`;

      printText('F2', 9.5, leftX, currentY, edu.institution || 'University');
      printText('F1', 8.5, 420, currentY, dates);
      currentY -= 12;

      let detailStr = degreeStudy;
      if (edu.grade) detailStr += ` | Grade: ${edu.grade}`;
      if (edu.location) detailStr += ` | ${edu.location}`;
      printText('F1', 8.5, leftX + 10, currentY, detailStr);
      currentY -= 14;
    }
  }

  // 7. Certifications & Achievements
  if (Array.isArray(resume.certifications) && resume.certifications.length > 0) {
    printSectionHeader('Certifications');
    for (const cert of resume.certifications) {
      if (currentY < 60) break;
      const certLine = `• ${cert.name || 'Certification'}${cert.issuer ? ' — ' + cert.issuer : ''}${cert.issueDate ? ' (' + cert.issueDate + ')' : ''}`;
      printText('F1', 8.5, leftX + 10, currentY, certLine);
      currentY -= 12;
    }
  }

  // 8. Languages
  if (Array.isArray(resume.languages) && resume.languages.length > 0) {
    printSectionHeader('Languages');
    const langStr = resume.languages
      .map((l) => (typeof l === 'string' ? l : `${l.language} (${l.proficiency || 'Fluent'})`))
      .join('  •  ');
    printText('F1', 8.5, leftX + 10, currentY, langStr);
    currentY -= 14;
  }

  // Footer: Document Watermark & Version
  const footerText = `VYLO Premium Resume Builder | ATS Verified | Version ${resume.version || 1} | Generated ${new Date().toISOString().slice(0, 10)}`;
  printText('F1', 7.5, leftX, 35, footerText);

  // End text object
  streamCommands.push('ET');

  const streamContent = streamCommands.join('\n');
  const streamLength = Buffer.byteLength(streamContent, 'utf8');

  // Build PDF 1.4 Object Structure
  const objects = [];

  // Obj 1: Catalog
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj');

  // Obj 2: Pages
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj');

  // Obj 3: Page (Letter 612x792)
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj'
  );

  // Obj 4: Regular Font (Helvetica)
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj');

  // Obj 5: Bold Font (Helvetica-Bold)
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj');

  // Obj 6: Content Stream
  objects.push(`6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj`);

  // Assemble file with Byte Offsets
  let pdfBuffer = Buffer.from('%PDF-1.4\n', 'utf8');
  const xrefOffsets = [];

  for (let i = 0; i < objects.length; i++) {
    xrefOffsets.push(pdfBuffer.length);
    pdfBuffer = Buffer.concat([pdfBuffer, Buffer.from(objects[i] + '\n', 'utf8')]);
  }

  const startXref = pdfBuffer.length;
  let xrefTable = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of xrefOffsets) {
    xrefTable += String(offset).padStart(10, '0') + ' 00000 n \n';
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  pdfBuffer = Buffer.concat([pdfBuffer, Buffer.from(xrefTable + trailer, 'utf8')]);
  return pdfBuffer;
}

module.exports = {
  generateATSResumePDF
};
