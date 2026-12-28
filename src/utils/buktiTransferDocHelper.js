import PizZip from 'pizzip';

/**
 * Pertajam & cerahkan tulisan struk/m-banking + auto-trim ruang kosong tepi + hitung ukuran maksimal pas 1 halaman A4.
 * Identik dengan engine Bukti Transfer Fasilitas di App.jsx agar hasil Google Docs tajam, cerah, dan tidak pecah ke halaman 2.
 */
export const prepareReceiptImageForDoc = (srcDataUrl, { maxDisplayW = 600, maxDisplayH = 590 } = {}) => {
  return new Promise((resolve) => {
    const fallback = {
      dataUrl: srcDataUrl,
      displayWidth: 340,
      displayHeight: Math.min(520, maxDisplayH)
    };
    if (!srcDataUrl) return resolve(fallback);

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width || 600;
        const origH = img.naturalHeight || img.height || 900;

        // 1. Render ke canvas resolusi tinggi (supersampling jika gambar kecil agar huruf tajam)
        const TARGET_MIN_W = 960;
        const MAX_WORK_W = 1200;
        const MAX_WORK_H = 1800;
        let scale = origW < TARGET_MIN_W ? TARGET_MIN_W / origW : 1;
        if (origW * scale > MAX_WORK_W || origH * scale > MAX_WORK_H) {
          scale = Math.min(MAX_WORK_W / origW, MAX_WORK_H / origH);
        }
        const workW = Math.max(1, Math.round(origW * scale));
        const workH = Math.max(1, Math.round(origH * scale));

        const workCanvas = document.createElement('canvas');
        workCanvas.width = workW;
        workCanvas.height = workH;
        const workCtx = workCanvas.getContext('2d');
        workCtx.imageSmoothingEnabled = true;
        workCtx.imageSmoothingQuality = 'high';
        workCtx.fillStyle = '#FFFFFF';
        workCtx.fillRect(0, 0, workW, workH);
        workCtx.drawImage(img, 0, 0, workW, workH);

        // 2. Auto-trim area kosong polos berlebih di tepi atas/bawah/kiri/kanan screenshot
        const imgDataObj = workCtx.getImageData(0, 0, workW, workH);
        const data = imgDataObj.data;

        const isRowUniform = (y) => {
          const xStart = Math.floor(workW * 0.08);
          const xEnd = Math.ceil(workW * 0.92);
          const baseIdx = (y * workW + xStart) * 4;
          const r0 = data[baseIdx], g0 = data[baseIdx + 1], b0 = data[baseIdx + 2];
          for (let x = xStart; x < xEnd; x += 3) {
            const idx = (y * workW + x) * 4;
            if (
              Math.abs(data[idx] - r0) > 8 ||
              Math.abs(data[idx + 1] - g0) > 8 ||
              Math.abs(data[idx + 2] - b0) > 8
            ) {
              return false;
            }
          }
          return true;
        };

        const isColUniform = (x, yTop, yBot) => {
          const yStart = Math.max(yTop, Math.floor(workH * 0.08));
          const yEnd = Math.min(yBot, Math.ceil(workH * 0.92));
          const baseIdx = (yStart * workW + x) * 4;
          const r0 = data[baseIdx], g0 = data[baseIdx + 1], b0 = data[baseIdx + 2];
          for (let y = yStart; y < yEnd; y += 3) {
            const idx = (y * workW + x) * 4;
            if (
              Math.abs(data[idx] - r0) > 8 ||
              Math.abs(data[idx + 1] - g0) > 8 ||
              Math.abs(data[idx + 2] - b0) > 8
            ) {
              return false;
            }
          }
          return true;
        };

        const maxTopTrim = Math.floor(workH * 0.22);
        let topTrim = 0;
        while (topTrim < maxTopTrim && isRowUniform(topTrim)) topTrim++;
        topTrim = Math.max(0, topTrim - 8);

        const maxBottomTrim = Math.floor(workH * 0.22);
        let bottomTrim = 0;
        while (bottomTrim < maxBottomTrim && isRowUniform(workH - 1 - bottomTrim)) bottomTrim++;
        bottomTrim = Math.max(0, bottomTrim - 8);

        const cropY = topTrim;
        const cropH = Math.max(120, workH - topTrim - bottomTrim);

        const maxSideTrim = Math.floor(workW * 0.22);
        let leftTrim = 0;
        while (leftTrim < maxSideTrim && isColUniform(leftTrim, cropY, cropY + cropH)) leftTrim++;
        leftTrim = Math.max(0, leftTrim - 8);

        let rightTrim = 0;
        while (rightTrim < maxSideTrim && isColUniform(workW - 1 - rightTrim, cropY, cropY + cropH)) rightTrim++;
        rightTrim = Math.max(0, rightTrim - 8);

        const cropX = leftTrim;
        const cropW = Math.max(120, workW - leftTrim - rightTrim);

        // 3. Adaptive Text Clarity Filter (memperjelas & mencerahkan tulisan struk/m-banking)
        const totalPixels = workW * workH;
        const lum = new Float32Array(totalPixels);
        let lumSum = 0;
        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          lum[p] = l;
          lumSum += l;
        }
        const avgLum = lumSum / Math.max(1, totalPixels);
        const isLightBg = avgLum > 135;

        const yMin = Math.max(3, cropY);
        const yMax = Math.min(workH - 3, cropY + cropH);
        const xMin = Math.max(3, cropX);
        const xMax = Math.min(workW - 3, cropX + cropW);

        for (let y = yMin; y < yMax; y++) {
          const rowOffset = y * workW;
          for (let x = xMin; x < xMax; x++) {
            const p = rowOffset + x;
            const l = lum[p];

            const meanNear = (
              lum[p - 1] + lum[p + 1] +
              lum[p - workW] + lum[p + workW]
            ) * 0.25;

            const meanWide = (
              lum[p - 2] + lum[p + 2] +
              lum[p - 2 * workW] + lum[p + 2 * workW] +
              lum[p - 3] + lum[p + 3] +
              lum[p - 3 * workW] + lum[p + 3 * workW]
            ) * 0.125;

            let newL = l;

            if (isLightBg) {
              const localStrokeDiff = meanWide - l;
              if (localStrokeDiff > 3.5) {
                newL -= localStrokeDiff * 0.72;
              }
              newL += (l - meanNear) * 0.55;

              if (newL > 243 && meanWide > 238) {
                newL = 255;
              } else if (newL < 225) {
                const norm = Math.max(0, newL) / 225;
                newL = Math.pow(norm, 1.22) * 225;
              }
            } else {
              const localStrokeDiff = l - meanWide;
              if (localStrokeDiff > 3.5) {
                newL += localStrokeDiff * 0.65;
              }
              newL += (l - meanNear) * 0.5;
            }

            newL = Math.max(0, Math.min(255, newL));

            const idx = p * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            const sat = Math.max(r, g, b) - Math.min(r, g, b);

            if (isLightBg && sat < 28 && newL < 210) {
              const v = Math.round(newL);
              data[idx] = v;
              data[idx + 1] = v;
              data[idx + 2] = v;
            } else if (l > 1) {
              const ratio = newL / l;
              data[idx] = Math.max(0, Math.min(255, Math.round(r * ratio)));
              data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * ratio)));
              data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * ratio)));
            }
          }
        }

        workCtx.putImageData(imgDataObj, 0, 0);

        // 4. Render area hasil crop ke canvas output
        const outCanvas = document.createElement('canvas');
        outCanvas.width = cropW;
        outCanvas.height = cropH;
        const outCtx = outCanvas.getContext('2d');
        outCtx.fillStyle = '#FFFFFF';
        outCtx.fillRect(0, 0, cropW, cropH);
        outCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

        // 5. Hitung dimensi tampilan maksimal memenuhi 1 halaman penuh tanpa berpindah ke halaman 2
        const fitRatio = Math.min(maxDisplayW / cropW, maxDisplayH / cropH);
        let displayWidth = Math.max(220, Math.round(cropW * fitRatio));
        const displayHeight = Math.max(220, Math.round(cropH * fitRatio));

        if (displayWidth / displayHeight < 0.62) {
          displayWidth = Math.min(maxDisplayW, Math.round(displayWidth * 1.18), Math.round(displayHeight * 0.62));
        }

        const enhancedDataUrl = outCanvas.toDataURL('image/jpeg', 0.92);
        resolve({
          dataUrl: enhancedDataUrl,
          displayWidth,
          displayHeight
        });
      } catch (err) {
        console.warn('Enhancement fallback:', err);
        const origW = img.naturalWidth || img.width || 500;
        const origH = img.naturalHeight || img.height || 800;
        const fitRatio = Math.min(maxDisplayW / origW, maxDisplayH / origH);
        resolve({
          dataUrl: srcDataUrl,
          displayWidth: Math.round(origW * fitRatio),
          displayHeight: Math.round(origH * fitRatio)
        });
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = srcDataUrl;
  });
};

/**
 * Membangun file DOCX native (OOXML) agar margin atas Google Docs pas 1.5 cm,
 * data rata titik dua tanpa border tabel, dan gambar bukti transfer maksimal pas 1 halaman.
 */
export const buildBuktiTransferDocxBlob = ({ titleText, detailRows = [], enhancedImg }) => {
  const escapeXmlStr = (unsafe) => {
    if (unsafe === undefined || unsafe === null) return '';
    return String(unsafe).replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case "'": return '&apos;';
        case '"': return '&quot;';
        default: return c;
      }
    });
  };

  const rawDataUrl = enhancedImg?.dataUrl || '';
  const isPng = rawDataUrl.startsWith('data:image/png');
  const imgExt = isPng ? 'png' : 'jpeg';
  const imgMime = isPng ? 'image/png' : 'image/jpeg';
  const base64Clean = rawDataUrl.includes(',') ? rawDataUrl.split(',')[1] : rawDataUrl;

  // Konversi pixel (96 DPI) ke EMU (1 px = 9525 EMU)
  const cx = Math.round((enhancedImg?.displayWidth || 380) * 9525);
  const cy = Math.round((enhancedImg?.displayHeight || 585) * 9525);

  // Hitung posisi tab-stop otomatis agar titik dua (:) dan isi data sejajar lurus vertikal tanpa border
  const maxLabelLen = detailRows.reduce((max, r) => {
    const clean = String(r.label || '').replace(/\s*:?\s*$/, '').length;
    return Math.max(max, clean);
  }, 0);
  const tabPosTwips = maxLabelLen > 17 ? 2880 : 2400;

  const detailsXml = detailRows.map((row, idx) => {
    const spaceBefore = idx === 0 ? 60 : 0;
    const spaceAfter = idx === detailRows.length - 1 ? 40 : 12;
    const cleanLabel = String(row.label || '').replace(/\s*:?\s*$/, '');
    return `
        <w:p>
          <w:pPr>
            <w:tabs>
              <w:tab w:val="left" w:pos="${tabPosTwips}"/>
            </w:tabs>
            <w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="220" w:lineRule="auto"/>
            <w:jc w:val="left"/>
          </w:pPr>
          <w:r>
            <w:rPr>
              <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
              <w:b/>
              <w:color w:val="000000"/>
              <w:sz w:val="22"/>
              <w:szCs w:val="22"/>
            </w:rPr>
            <w:t xml:space="preserve">${escapeXmlStr(cleanLabel)}</w:t>
          </w:r>
          <w:r>
            <w:rPr>
              <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
              <w:color w:val="000000"/>
              <w:sz w:val="22"/>
              <w:szCs w:val="22"/>
            </w:rPr>
            <w:tab/>
            <w:t xml:space="preserve">: ${escapeXmlStr(row.value)}</w:t>
          </w:r>
        </w:p>`;
  }).join('');

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
          <w:color w:val="064E3B"/>
          <w:sz w:val="20"/>
          <w:szCs w:val="20"/>
        </w:rPr>
        <w:t>TAMAN MARGASATWA RAGUNAN</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:pBdr>
          <w:bottom w:val="single" w:sz="6" w:space="4" w:color="059669"/>
        </w:pBdr>
        <w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
          <w:b/>
          <w:color w:val="059669"/>
          <w:spacing w:val="20"/>
          <w:sz w:val="25"/>
          <w:szCs w:val="25"/>
        </w:rPr>
        <w:t>${escapeXmlStr(titleText)}</w:t>
      </w:r>
    </w:p>
    ${detailsXml}
    <w:p>
      <w:pPr>
        <w:spacing w:before="20" w:after="0" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0">
            <wp:extent cx="${cx}" cy="${cy}"/>
            <wp:effectExtent l="0" t="0" r="0" b="0"/>
            <wp:docPr id="1" name="Bukti Transfer"/>
            <wp:cNvGraphicFramePr>
              <a:graphicFrameLocks noChangeAspect="1"/>
            </wp:cNvGraphicFramePr>
            <a:graphic>
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic>
                  <pic:nvPicPr>
                    <pic:cNvPr id="0" name="receipt.${imgExt}"/>
                    <pic:cNvPicPr>
                      <a:picLocks noChangeAspect="1" noChangeArrowheads="1"/>
                    </pic:cNvPicPr>
                  </pic:nvPicPr>
                  <pic:blipFill>
                    <a:blip r:embed="rId2"/>
                    <a:stretch>
                      <a:fillRect/>
                    </a:stretch>
                  </pic:blipFill>
                  <pic:spPr bwMode="auto">
                    <a:xfrm>
                      <a:off x="0" y="0"/>
                      <a:ext cx="${cx}" cy="${cy}"/>
                    </a:xfrm>
                    <a:prstGeom prst="rect">
                      <a:avLst/>
                    </a:prstGeom>
                  </pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>
    </w:p>
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="850" w:right="900" w:bottom="120" w:left="900" w:header="0" w:footer="0" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="${imgExt}" ContentType="${imgMime}"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/receipt.${imgExt}"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
</w:styles>`;

  const zip = new PizZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/_rels/document.xml.rels', docRelsXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/document.xml', documentXml);
  zip.file(`word/media/receipt.${imgExt}`, base64Clean, { base64: true });

  return zip.generate({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE'
  });
};
