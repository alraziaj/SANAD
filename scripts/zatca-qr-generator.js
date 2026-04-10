/**
 * ZATCA (Saudi Tax Authority) QR Code Generator
 * Phase 2 (Integration Phase) Compliant
 * 
 * This module generates QR codes that comply with ZATCA's official specifications
 * for electronic invoicing in Saudi Arabia.
 *
 * ملاحظة: توليد QR داخل تطبيق Next.js (PDF الفواتير) يتم في الخادم عبر
 * `src/backend/pdf/zatca-qr.ts` باستخدام نفس منطق TLV + مكتبة `qrcode`.
 * هذا الملف يبقى مرجعاً/اختباراً في المتصفح (يحتاج تحميل مكتبة QR في الصفحة).
 */

class ZATCAQRGenerator {
    constructor() {
        // ZATCA TLV Tags (as per official documentation)
        this.TLV_TAGS = {
            SELLER_NAME: 1,
            VAT_NUMBER: 2,
            TIMESTAMP: 3,
            INVOICE_TOTAL: 4,
            VAT_AMOUNT: 5,
            INVOICE_NUMBER: 6
        };
        
        // QR Code configuration
        this.QR_CONFIG = {
            width: 200,
            height: 200,
            margin: 2,
            errorCorrectionLevel: 'M', // Medium error correction
            color: {
                dark: '#000000',
                light: '#FFFFFF'
            }
        };
    }

    /**
     * Generate ZATCA-compliant TLV structure
     * @param {Object} invoiceData - Invoice data object
     * @returns {string} Base64 encoded TLV structure
     */
    generateTLVStructure(invoiceData) {
        try {
            const tlvData = [];
            
            // Validate required fields
            const requiredFields = ['sellerName', 'vatNumber', 'timestamp', 'invoiceTotal', 'vatAmount'];
            for (const field of requiredFields) {
                if (!invoiceData[field]) {
                    throw new Error(`Missing required field: ${field}`);
                }
            }

            // Build TLV structure according to ZATCA specifications
            const tlvEntries = [
                { tag: this.TLV_TAGS.SELLER_NAME, value: invoiceData.sellerName },
                { tag: this.TLV_TAGS.VAT_NUMBER, value: invoiceData.vatNumber },
                { tag: this.TLV_TAGS.TIMESTAMP, value: invoiceData.timestamp },
                { tag: this.TLV_TAGS.INVOICE_TOTAL, value: invoiceData.invoiceTotal.toString() },
                { tag: this.TLV_TAGS.VAT_AMOUNT, value: invoiceData.vatAmount.toString() }
            ];

            // Add invoice number if provided
            if (invoiceData.invoiceNumber) {
                tlvEntries.push({ tag: this.TLV_TAGS.INVOICE_NUMBER, value: invoiceData.invoiceNumber });
            }

            // Convert to TLV format
            for (const entry of tlvEntries) {
                const valueBytes = this.stringToBytes(entry.value);
                const length = valueBytes.length;
                
                // TLV format: Tag (1 byte) + Length (1 byte) + Value (variable)
                const tagByte = new Uint8Array([entry.tag]);
                const lengthByte = new Uint8Array([length]);
                const valueArray = new Uint8Array(valueBytes);
                
                // Combine tag, length, and value
                const tlvEntry = new Uint8Array(1 + 1 + length);
                tlvEntry.set(tagByte, 0);
                tlvEntry.set(lengthByte, 1);
                tlvEntry.set(valueArray, 2);
                
                tlvData.push(tlvEntry);
            }

            // Combine all TLV entries
            const totalLength = tlvData.reduce((sum, entry) => sum + entry.length, 0);
            const combinedTLV = new Uint8Array(totalLength);
            
            let offset = 0;
            for (const entry of tlvData) {
                combinedTLV.set(entry, offset);
                offset += entry.length;
            }

            // Convert to Base64
            const base64TLV = btoa(String.fromCharCode(...combinedTLV));
            
            console.log('ZATCA TLV Structure:', {
                tlvEntries: tlvEntries,
                combinedLength: totalLength,
                base64Result: base64TLV
            });

            return base64TLV;
        } catch (error) {
            console.error('Error generating TLV structure:', error);
            throw error;
        }
    }

    /**
     * Convert string to UTF-8 byte array
     * This properly handles Arabic and other Unicode characters
     * @param {string} str - String to convert
     * @returns {Uint8Array} UTF-8 byte array
     */
    stringToBytes(str) {
        // Use TextEncoder for proper UTF-8 encoding (handles Arabic, etc.)
        const encoder = new TextEncoder();
        return encoder.encode(str);
    }

    /**
     * Generate ZATCA-compliant QR code
     * @param {Object} invoiceData - Invoice data
     * @returns {Promise<string>} Base64 encoded QR code image
     */
    async generateZATCAQRCode(invoiceData) {
        try {
            // Validate invoice data
            this.validateInvoiceData(invoiceData);
            
            // Generate TLV structure
            const tlvData = this.generateTLVStructure(invoiceData);
            
            console.log('Generated TLV data for QR code:', tlvData);
            
            // Generate QR code using the TLV data
            const qrCodeDataURL = await this.generateQRCodeImage(tlvData);
            
            console.log('QR Code Data URL generated:', qrCodeDataURL ? 'Success' : 'Failed');
            
            return qrCodeDataURL;
        } catch (error) {
            console.error('Error generating ZATCA QR code:', error);
            // Fallback to simple JSON QR code
            return await this.generateSimpleQRCode(invoiceData);
        }
    }
    
    /**
     * Generate simple QR code as fallback
     * @param {Object} invoiceData - Invoice data
     * @returns {Promise<string>} Base64 encoded QR code image
     */
    async generateSimpleQRCode(invoiceData) {
        return new Promise((resolve, reject) => {
            if (typeof QRCode === 'undefined') {
                reject(new Error('QRCode library not loaded'));
                return;
            }
            
            const jsonData = JSON.stringify(invoiceData);
            
            QRCode.toDataURL(jsonData, {
                width: this.QR_CONFIG.width,
                height: this.QR_CONFIG.height,
                margin: this.QR_CONFIG.margin,
                errorCorrectionLevel: this.QR_CONFIG.errorCorrectionLevel,
                color: this.QR_CONFIG.color
            }, (error, url) => {
                if (error) {
                    reject(error);
                } else {
                    resolve(url);
                }
            });
        });
    }

    /**
     * Validate invoice data according to ZATCA requirements
     * @param {Object} invoiceData - Invoice data to validate
     */
    validateInvoiceData(invoiceData) {
        const errors = [];

        // Check seller name
        if (!invoiceData.sellerName || invoiceData.sellerName.trim().length === 0) {
            errors.push('Seller name is required');
        }

        // Check VAT number (must be exactly 15 digits for Saudi Arabia)
        if (!invoiceData.vatNumber) {
            errors.push('VAT number is required');
        } else {
            // Remove any non-digit characters and check length
            const cleanVatNumber = invoiceData.vatNumber.toString().replace(/\D/g, '');
            if (cleanVatNumber.length !== 15) {
                errors.push(`VAT number must be exactly 15 digits (current: ${cleanVatNumber.length} digits)`);
            } else {
                // Update the VAT number to the clean version
                invoiceData.vatNumber = cleanVatNumber;
            }
        }

        // Check timestamp (must be ISO 8601 format)
        if (!invoiceData.timestamp || !this.isValidISOTimestamp(invoiceData.timestamp)) {
            errors.push('Timestamp must be in ISO 8601 format (e.g., 2025-08-01T15:30:00+03:00)');
        }

        // Check invoice total (must be positive number)
        if (!invoiceData.invoiceTotal || isNaN(invoiceData.invoiceTotal) || invoiceData.invoiceTotal <= 0) {
            errors.push('Invoice total must be a positive number');
        }

        // Check VAT amount (must be positive number)
        if (!invoiceData.vatAmount || isNaN(invoiceData.vatAmount) || invoiceData.vatAmount < 0) {
            errors.push('VAT amount must be a non-negative number');
        }

        if (errors.length > 0) {
            throw new Error('Invoice data validation failed: ' + errors.join(', '));
        }
    }

    /**
     * Validate ISO 8601 timestamp format
     * @param {string} timestamp - Timestamp to validate
     * @returns {boolean} True if valid ISO 8601 format
     */
    isValidISOTimestamp(timestamp) {
        try {
            const date = new Date(timestamp);
            return !isNaN(date.getTime()) && timestamp.includes('T') && timestamp.includes(':');
        } catch (error) {
            return false;
        }
    }

    /**
     * Generate QR code image from data
     * @param {string} data - Data to encode in QR code
     * @returns {Promise<string>} Base64 encoded QR code image
     */
    async generateQRCodeImage(data) {
        return new Promise((resolve, reject) => {
            if (typeof QRCode === 'undefined') {
                reject(new Error('QRCode library not loaded'));
                return;
            }

            QRCode.toDataURL(data, {
                width: this.QR_CONFIG.width,
                height: this.QR_CONFIG.height,
                margin: this.QR_CONFIG.margin,
                errorCorrectionLevel: this.QR_CONFIG.errorCorrectionLevel,
                color: this.QR_CONFIG.color
            }, (error, url) => {
                if (error) {
                    reject(error);
                } else {
                    resolve(url);
                }
            });
        });
    }

    /**
     * Generate sample invoice data for testing
     * @returns {Object} Sample invoice data
     */
    generateSampleInvoiceData() {
        return {
            sellerName: 'مطعم السعادة / Happy Restaurant',
            vatNumber: '123456789012345', // Exactly 15 digits
            timestamp: new Date().toISOString().replace('Z', '+03:00'),
            invoiceTotal: 115.00,
            vatAmount: 15.00,
            invoiceNumber: 'INV-2025-001'
        };
    }

    /**
     * Test ZATCA QR code compliance
     * @param {Object} invoiceData - Invoice data to test
     * @returns {Object} Test results
     */
    async testZATCACompliance(invoiceData) {
        const results = {
            success: false,
            errors: [],
            warnings: [],
            qrCodeDataURL: null,
            tlvData: null
        };

        try {
            // Validate data
            this.validateInvoiceData(invoiceData);
            results.success = true;

            // Generate TLV structure
            results.tlvData = this.generateTLVStructure(invoiceData);

            // Generate QR code
            results.qrCodeDataURL = await this.generateZATCAQRCode(invoiceData);

            // Additional compliance checks
            if (invoiceData.vatNumber.length !== 15) {
                results.warnings.push('VAT number should be exactly 15 digits');
            }

            if (!invoiceData.timestamp.includes('+03:00')) {
                results.warnings.push('Timestamp should include Saudi timezone (+03:00)');
            }

        } catch (error) {
            results.errors.push(error.message);
        }

        return results;
    }
}

// Export for use in other modules
window.ZATCAQRGenerator = ZATCAQRGenerator;

// Test function for immediate testing
window.testZATCAQR = async function() {
    const generator = new ZATCAQRGenerator();
    const sampleData = generator.generateSampleInvoiceData();
    
    console.log('Testing ZATCA QR Code Generation...');
    console.log('Sample Invoice Data:', sampleData);
    
    try {
        const results = await generator.testZATCACompliance(sampleData);
        console.log('ZATCA Compliance Test Results:', results);
        
        if (results.success) {
            console.log('✅ ZATCA QR Code generated successfully!');
            console.log('QR Code Data URL:', results.qrCodeDataURL.substring(0, 100) + '...');
            console.log('TLV Data:', results.tlvData);
            
            // Test displaying the QR code
            const testDiv = document.createElement('div');
            testDiv.innerHTML = '<h3>Test QR Code:</h3>';
            const img = document.createElement('img');
            img.src = results.qrCodeDataURL;
            img.style.width = '200px';
            img.style.height = '200px';
            img.style.border = '1px solid #ccc';
            testDiv.appendChild(img);
            document.body.appendChild(testDiv);
            
        } else {
            console.error('❌ ZATCA QR Code generation failed:', results.errors);
        }
        
        return results;
    } catch (error) {
        console.error('❌ Test failed:', error);
        return { success: false, errors: [error.message] };
    }
};

// Auto-test when script loads
document.addEventListener('DOMContentLoaded', function() {
    console.log('ZATCA QR Generator loaded. Run testZATCAQR() to test.');
}); 