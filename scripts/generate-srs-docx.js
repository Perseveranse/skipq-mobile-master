const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const workspace = 'c:/Users/Evelyn Esenam Avoxe/Desktop/skipq-mobile-master';
const sourcePath = path.join(workspace, 'SRS.md');
const outputPath = path.join(workspace, 'SRS.docx');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'srs-docx-'));
const wordDir = path.join(tempDir, 'word');
const relsDir = path.join(wordDir, '_rels');
const rootRelsDir = path.join(tempDir, '_rels');

fs.mkdirSync(wordDir, { recursive: true });
fs.mkdirSync(relsDir, { recursive: true });
fs.mkdirSync(rootRelsDir, { recursive: true });

const content = fs.readFileSync(sourcePath, 'utf8');
const lines = content.split(/\r?\n/);

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildParagraph(text) {
  if (!text || text.trim() === '') {
    return '<w:p/>\n';
  }
  return `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>\n`;
}

const body = lines.map(buildParagraph).join('');

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

fs.writeFileSync(path.join(wordDir, 'document.xml'), documentXml, 'utf8');

const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

fs.writeFileSync(path.join(tempDir, '[Content_Types].xml'), contentTypesXml, 'utf8');

const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

fs.writeFileSync(path.join(rootRelsDir, '.rels'), rootRelsXml, 'utf8');

const documentRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`;

fs.writeFileSync(path.join(relsDir, 'document.xml.rels'), documentRelsXml, 'utf8');

const zipPath = path.join(tempDir, 'SRS.zip');
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${tempDir}/*' -DestinationPath '${zipPath}' -Force`], { stdio: 'inherit' });

fs.copyFileSync(zipPath, outputPath);

console.log(`Created ${outputPath}`);
