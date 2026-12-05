/**
 * VYLO Module 4: ATS Resume PDF Generation Service
 * Generates standards-compliant, multi-page, ATS-optimized PDF 1.4 documents
 * using pure Node.js Buffer manipulation without external binaries or network dependencies.
 */

/**
 * Escapes characters for PDF literal strings (parentheses, backslashes, non-ASCII normalization)
 */
function escapePdfText(str) {
  if (!str) return '';
  return String(str)
    .replace(/\u2022/g, '-') // normalize bullet to WinAnsi-safe hyphen/dash if outside basic ASCII
    .replace(/\u2013|\u2014/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[\r\n\t]/g, ' ');
}

/**
 * Wraps multiline text (preserving explicit newlines) to fit within maxChars per line
 */
function wrapText(text, maxChars = 88) {
  if (!text) return [];
  const paragraphs = String(text).split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      if ((currentLine + ' ' + word).trim().length <= maxChars) {
        currentLine = (currentLine + ' ' + word).trim();
      } else {
        if (currentLine) lines.push(currentLine);
        if (word.length > maxChars) {
          // Break very long single tokens (e.g. URLs)
          for (let i = 0; i < word.length; i += maxChars) {
            lines.push(word.slice(i, i + maxChars));
          }
          currentLine = '';
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

/**
 * Generates an ATS-compliant, single/multi-page PDF 1.4 document with all 10 resume sections
 * @param {object} resume - Resume document
 * @param {object} [options]
 * @returns {Buffer} PDF binary buffer
 */
function generateATSResumePDF(resume, options = {}) {
  const pInfo = resume.personalInfo || {};
  const fullName = pInfo.fullName || 'Candidate Name';
  const targetRole = resume.targetRole || resume.title || '';

  const pages = [[]];
  let currentCommands = pages[0];
  let currentY = 750;
  const leftX = 50;
  const minY = 62;

  const startTextBlock = () => currentCommands.push('BT');
  const endTextBlock = () => currentCommands.push('ET');

  const printText = (font, size, x, y, text) => {
    currentCommands.push(`/${font} ${size} Tf`);
    currentCommands.push(`${x} ${y} Td`);
    currentCommands.push(`(${escapePdfText(text)}) Tj`);
    currentCommands.push(`-${x} -${y} Td`);
  };

  const newPage = () => {
    endTextBlock();
    const nextPageCmds = [];
    pages.push(nextPageCmds);
    currentCommands = nextPageCmds;
    currentY = 750;
    startTextBlock();
  };

  const ensureSpace = (neededHeight = 24) => {
    if (currentY - neededHeight < minY) {
      newPage();
    }
  };

  const printSectionHeader = (title) => {
    ensureSpace(44);
    currentY -= 16;
    printText('F2', 11, leftX, currentY, title.toUpperCase());
    currentY -= 4;
    endTextBlock();
    currentCommands.push(`0.5 w 0.2 0.2 0.2 RG ${leftX} ${currentY} m 562 ${currentY} l S`);
    startTextBlock();
    currentY -= 13;
  };

  const printBulletBlock = (text, indent = 10, maxChars = 84) => {
    const lines = wrapText(text, maxChars);
    lines.forEach((line, idx) => {
      ensureSpace(14);
      const prefix = idx === 0 ? '* ' : '  ';
      printText('F1', 8.5, leftX + indent, currentY, `${prefix}${line}`);
      currentY -= 11;
    });
  };

  startTextBlock();

  // 1. Header: Full Name, Target Role, Contact Details
  printText('F2', 18, leftX, currentY, fullName);
  currentY -= 16;

  if (targetRole) {
    printText('F1', 11, leftX, currentY, targetRole);
    currentY -= 14;
  }

  const contactParts = [];
  if (pInfo.email) contactParts.push(pInfo.email);
  if (pInfo.phone) contactParts.push(pInfo.phone);
  if (pInfo.location) contactParts.push(pInfo.location);
  if (pInfo.linkedin) contactParts.push(pInfo.linkedin.replace(/^https?:\/\/(www\.)?/, ''));
  if (pInfo.github) contactParts.push(pInfo.github.replace(/^https?:\/\/(www\.)?/, ''));
  if (pInfo.portfolio) contactParts.push(pInfo.portfolio.replace(/^https?:\/\/(www\.)?/, ''));

  const contactLine = contactParts.join('  |  ');
  if (contactLine) {
    const wrappedContact = wrapText(contactLine, 98);
    for (const cLine of wrappedContact) {
      printText('F1', 8.5, leftX, currentY, cLine);
      currentY -= 11;
    }
  }

  // 2. Professional Summary
  if (resume.summary && resume.summary.trim()) {
    printSectionHeader('Professional Summary');
    const summaryLines = wrapText(resume.summary.trim(), 90);
    for (const line of summaryLines) {
      ensureSpace(14);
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
        let lineText = '';
        if (typeof skillItem === 'string') {
          lineText = skillItem;
        } else if (skillItem.category && Array.isArray(skillItem.items) && skillItem.items.length > 0) {
          lineText = `${skillItem.category}: ${skillItem.items.join(', ')}`;
        } else if (skillItem.category && typeof skillItem.items === 'string' && skillItem.items.trim()) {
          lineText = `${skillItem.category}: ${skillItem.items}`;
        } else if (skillItem.name) {
          lineText = skillItem.name;
        }

        if (lineText) {
          printBulletBlock(lineText, 6, 86);
        }
      }
    }
  }

  // 4. Work Experience & Internships
  if (Array.isArray(resume.experience) && resume.experience.length > 0) {
    printSectionHeader('Work Experience & Internships');
    for (const exp of resume.experience) {
      ensureSpace(32);
      const roleTitle = exp.role || exp.position || 'Role';
      const roleCompany = exp.company ? `${roleTitle} | ${exp.company}` : roleTitle;
      const dateStr = [exp.startDate, exp.current ? 'Present' : exp.endDate]
        .filter(Boolean)
        .join(' - ');
      const dateLoc = `${dateStr}${exp.location ? (dateStr ? ' | ' : '') + exp.location : ''}`;

      if (roleCompany.length > 52 && dateLoc) {
        for (const rLine of wrapText(roleCompany, 84)) {
          ensureSpace(14);
          printText('F2', 9.5, leftX, currentY, rLine);
          currentY -= 12;
        }
        printText('F1', 8.5, leftX, currentY, dateLoc);
        currentY -= 12;
      } else {
        printText('F2', 9.5, leftX, currentY, roleCompany);
        if (dateLoc) {
          printText('F1', 8.5, 375, currentY, dateLoc.slice(0, 38));
        }
        currentY -= 13;
      }

      if (exp.description && exp.description.trim()) {
        printBulletBlock(exp.description, 10, 84);
      }

      if (Array.isArray(exp.highlights)) {
        for (const hl of exp.highlights) {
          if (hl && hl.trim()) {
            printBulletBlock(hl, 10, 84);
          }
        }
      }
      currentY -= 4;
    }
  }

  // 5. Education
  if (Array.isArray(resume.education) && resume.education.length > 0) {
    printSectionHeader('Education');
    for (const edu of resume.education) {
      ensureSpace(30);
      const dates = [edu.startDate, edu.current ? 'Present' : edu.endDate].filter(Boolean).join(' - ');
      const inst = edu.institution || 'University';

      if (inst.length > 56 && dates) {
        printText('F2', 9.5, leftX, currentY, inst);
        currentY -= 12;
        printText('F1', 8.5, leftX, currentY, dates);
        currentY -= 12;
      } else {
        printText('F2', 9.5, leftX, currentY, inst);
        if (dates) {
          printText('F1', 8.5, 420, currentY, dates);
        }
        currentY -= 12;
      }

      const degreeStudy = `${edu.degree || 'Degree'}${edu.fieldOfStudy ? ' in ' + edu.fieldOfStudy : ''}`;
      let detailStr = degreeStudy;
      if (edu.grade) detailStr += ` | Grade: ${edu.grade}`;
      if (edu.location) detailStr += ` | ${edu.location}`;

      for (const dLine of wrapText(detailStr, 86)) {
        ensureSpace(14);
        printText('F1', 8.5, leftX + 10, currentY, dLine);
        currentY -= 12;
      }

      if (Array.isArray(edu.highlights)) {
        for (const hl of edu.highlights) {
          if (hl && hl.trim()) {
            printBulletBlock(hl, 10, 84);
          }
        }
      }
      currentY -= 3;
    }
  }

  // 6. Key Projects
  if (Array.isArray(resume.projects) && resume.projects.length > 0) {
    printSectionHeader('Key Projects');
    for (const proj of resume.projects) {
      ensureSpace(30);
      const techs = Array.isArray(proj.technologies) && proj.technologies.length > 0
        ? ` (${proj.technologies.join(', ')})`
        : '';
      const projTitle = `${proj.title || 'Project'}${techs}`;
      const projLink = (proj.link || proj.githubLink || '').replace(/^https?:\/\//, '');

      if (projTitle.length > 52 && projLink) {
        for (const pLine of wrapText(projTitle, 84)) {
          ensureSpace(14);
          printText('F2', 9.5, leftX, currentY, pLine);
          currentY -= 12;
        }
        printText('F1', 8, leftX, currentY, projLink.slice(0, 84));
        currentY -= 12;
      } else {
        printText('F2', 9.5, leftX, currentY, projTitle);
        if (projLink) {
          printText('F1', 8, 410, currentY, projLink.slice(0, 34));
        }
        currentY -= 13;
      }

      if (proj.description && proj.description.trim()) {
        printBulletBlock(proj.description, 10, 84);
      }

      if (Array.isArray(proj.highlights)) {
        for (const ph of proj.highlights) {
          if (ph && ph.trim()) {
            printBulletBlock(ph, 10, 84);
          }
        }
      }
      currentY -= 4;
    }
  }

  // 7. Certifications
  if (Array.isArray(resume.certifications) && resume.certifications.length > 0) {
    printSectionHeader('Certifications');
    for (const cert of resume.certifications) {
      const certLine = `${cert.name || 'Certification'}${cert.issuer ? ' - ' + cert.issuer : ''}${cert.issueDate ? ' (' + cert.issueDate + ')' : ''}${cert.credentialUrl ? ' | ' + cert.credentialUrl.replace(/^https?:\/\//, '') : ''}`;
      printBulletBlock(certLine, 6, 86);
    }
  }

  // 8. Honors & Achievements
  if (Array.isArray(resume.achievements) && resume.achievements.length > 0) {
    printSectionHeader('Honors & Achievements');
    for (const ach of resume.achievements) {
      const achLine = `${ach.title || 'Achievement'}${ach.date ? ' (' + ach.date + ')' : ''}${ach.description ? ': ' + ach.description : ''}`;
      printBulletBlock(achLine, 6, 86);
    }
  }

  // 9. Languages
  if (Array.isArray(resume.languages) && resume.languages.length > 0) {
    printSectionHeader('Languages');
    const langStr = resume.languages
      .map((l) => (typeof l === 'string' ? l : `${l.language} (${l.proficiency || 'Fluent'})`))
      .join('  |  ');
    for (const lLine of wrapText(langStr, 86)) {
      ensureSpace(14);
      printText('F1', 8.5, leftX + 6, currentY, lLine);
      currentY -= 13;
    }
  }

  // 10. Custom Sections
  if (Array.isArray(resume.customSections) && resume.customSections.length > 0) {
    for (const sec of resume.customSections) {
      if (!sec || (!sec.heading && !sec.content && (!Array.isArray(sec.items) || sec.items.length === 0))) {
        continue;
      }
      printSectionHeader(sec.heading || 'Additional Information');
      if (sec.content && sec.content.trim()) {
        for (const cLine of wrapText(sec.content, 88)) {
          ensureSpace(14);
          printText('F1', 8.5, leftX + 6, currentY, cLine);
          currentY -= 12;
        }
      }
      if (Array.isArray(sec.items)) {
        for (const item of sec.items) {
          if (item && item.trim()) {
            printBulletBlock(item, 6, 86);
          }
        }
      }
    }
  }

  endTextBlock();

  // Add footer watermark & page number to every generated page
  const totalPages = pages.length;
  const generatedDate = new Date().toISOString().slice(0, 10);
  pages.forEach((pageCmds, pageIdx) => {
    const footerText = `VYLO Premium Resume Builder | ATS Verified | Version ${resume.version || 1} | Page ${pageIdx + 1} of ${totalPages} | Generated ${generatedDate}`;
    pageCmds.push('BT');
    pageCmds.push('/F1 7.5 Tf');
    pageCmds.push(`${leftX} 30 Td`);
    pageCmds.push(`(${escapePdfText(footerText)}) Tj`);
    pageCmds.push(`-${leftX} -30 Td`);
    pageCmds.push('ET');
  });

  // Build Multi-Page PDF 1.4 Object Structure
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Font F1, Obj 4: Font F2
  // Followed by pairs of (Page Obj, Content Stream Obj)
  const objects = [];
  const firstPageObjNum = 5;
  const kidsRefs = pages.map((_, idx) => `${firstPageObjNum + idx * 2} 0 R`).join(' ');

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj');
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${totalPages} >>\nendobj`);
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj');

  pages.forEach((pageCmds, idx) => {
    const pageObjNum = firstPageObjNum + idx * 2;
    const streamObjNum = pageObjNum + 1;
    const streamContent = pageCmds.join('\n');
    const streamLength = Buffer.byteLength(streamContent, 'utf8');

    objects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjNum} 0 R >>\nendobj`
    );
    objects.push(
      `${streamObjNum} 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj`
    );
  });

  // Assemble file with exact byte offsets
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
