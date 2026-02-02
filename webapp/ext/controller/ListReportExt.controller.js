sap.ui.define([
    "sap/ui/core/Fragment", 
    "sap/m/MessageToast", 
    "sap/m/MessageBox", 
    "xlsx"
], function (Fragment, MessageToast, MessageBox, XLSX) {
    "use strict";

    return {
        excelSheetsData: [],
        pDialog: null,

        // ===== INITIALIZATION AND SETUP =====
        onInit: function() {
            console.log("🚀 Controller initialized");
            if (this.extensionAPI) {
                console.log("✅ Extension API available");
            }
        },

        onAfterRendering: function() {
            console.log("🎨 onAfterRendering called - setting up all functionality");
            var that = this;
            
            // Wait for UI to be fully rendered then setup all features
            setTimeout(() => {
                that.setupRowSelectability();
                that.interceptFunctionImportButtons();
            }, 1000);
        },

        // ===== ROW SELECTABILITY MANAGEMENT =====
        setupRowSelectability: function() {
            console.log("🔧 Setting up row selectability");
            this.updateRowSelectability();
            this.attachTableUpdateEvents();
        },

        attachTableUpdateEvents: function() {
            var oSmartTable = this.getView().byId("listReport");
            if (!oSmartTable) {
                console.warn("⚠️ SmartTable 'listReport' not found");
                return;
            }
            
            var oTable = oSmartTable.getTable();
            if (!oTable) {
                console.warn("⚠️ Inner table not found");
                return;
            }

            var that = this;
            
            // Attach to update events for different table types
            if (oTable.attachUpdateFinished) {
                oTable.attachUpdateFinished(function() {
                    console.log("📊 Table update finished - updating row selectability");
                    setTimeout(() => that.updateRowSelectability(), 100);
                });
            }
            
            if (oTable.attachDataReceived) {
                oTable.attachDataReceived(function() {
                    console.log("📊 Table data received - updating row selectability");
                    setTimeout(() => that.updateRowSelectability(), 100);
                });
            }
        },

        updateRowSelectability: function() {
            var oSmartTable = this.getView().byId("listReport");
            if (!oSmartTable) return;
            
            var oTable = oSmartTable.getTable();
            if (!oTable || !oTable.getItems) return;
            
            console.log("🔄 Updating row selectability");
            var processedCount = 0;
            var totalCount = 0;
            
            var aItems = oTable.getItems();
            aItems.forEach(function(oItem) {
                totalCount++;
                var oContext = oItem.getBindingContext();
                if (!oContext) return;
                
                var oData = oContext.getObject();
                if (!oData) return;
                
                // Check if GrNumber exists and is not empty
                var hasGrNumber = oData.GrNumber && oData.GrNumber.trim() !== '';
                
                if (hasGrNumber) {
                    processedCount++;
                    // Disable selection for processed records
                    if (typeof oItem.setSelectable === "function") {
                        oItem.setSelectable(false);
                        oItem.addStyleClass("sapUiTableRowDisabled");
                    } else if (oItem.getMultiSelectControl && oItem.getMultiSelectControl()) {
                        oItem.getMultiSelectControl().setEnabled(false);
                        oItem.addStyleClass("sapUiTableRowDisabled");
                    }
                } else {
                    // Enable selection for unprocessed records
                    if (typeof oItem.setSelectable === "function") {
                        oItem.setSelectable(true);
                        oItem.removeStyleClass("sapUiTableRowDisabled");
                    } else if (oItem.getMultiSelectControl && oItem.getMultiSelectControl()) {
                        oItem.getMultiSelectControl().setEnabled(true);
                        oItem.removeStyleClass("sapUiTableRowDisabled");
                    }
                }
            });
            
            console.log(`📊 Row selectability updated: ${processedCount}/${totalCount} rows disabled`);
        },

        // ===== FUNCTION IMPORT BUTTON INTERCEPTION =====
        interceptFunctionImportButtons: function() {
            console.log("🔍 Looking for statusUpdate FunctionImport buttons...");
            
            var that = this;
            var buttonsFound = 0;
            
            // Method 1: Find buttons by text content
            jQuery("button").each(function() {
                var $button = jQuery(this);
                var sButtonText = $button.text() || "";
                var sAriaLabel = $button.attr("aria-label") || "";
                var sTitle = $button.attr("title") || "";
                
                // Check if this is a Process Data button
                if ((sButtonText.includes("Process Data") || 
                    sButtonText.includes("PO & GR Post") ||
                    sAriaLabel.includes("Process Data") ||
                    sTitle.includes("Process Data")) &&
                    !$button.hasClass("hijacked")) {
                    
                    console.log("🎯 Found Process Data button:", sButtonText);
                    that.hijackFunctionImportButton(this, buttonsFound);
                    buttonsFound++;
                }
            });
            
            // Method 2: Find buttons in table toolbars specifically
            jQuery(".sapMListTblHeaderToolbar button, .sapUiTableToolbar button, .sapMTB button").each(function() {
                var $button = jQuery(this);
                var sButtonText = $button.text() || "";
                
                if ((sButtonText.includes("Process Data") || sButtonText.includes("PO & GR Post")) && 
                    !$button.hasClass("hijacked")) {
                    console.log("🎯 Found toolbar Process Data button:", sButtonText);
                    that.hijackFunctionImportButton(this, buttonsFound);
                    buttonsFound++;
                }
            });
            
            console.log("📊 Total FunctionImport buttons intercepted:", buttonsFound);
            
            // If no buttons found, try again after a delay
            if (buttonsFound === 0) {
                console.log("⏳ No buttons found, retrying in 2 seconds...");
                setTimeout(() => {
                    this.interceptFunctionImportButtons();
                }, 2000);
            }
        },

        hijackFunctionImportButton: function(oDOMButton, index) {
            console.log("🔧 Hijacking FunctionImport button", index);
            
            var that = this;
            var $button = jQuery(oDOMButton);
            
            // Mark as hijacked to avoid double-processing
            $button.addClass("hijacked");
            
            // Store any existing click handlers
            var originalEvents = $button.data('events');
            var originalClickHandlers = originalEvents ? originalEvents.click : [];
            
            // Remove all existing click handlers
            $button.off('click');
            
            // Add our interceptor that validates selection and shows confirmation
            $button.on('click', function(e) {
                console.log("🚨 FunctionImport button clicked - validating selection");
                e.preventDefault();
                e.stopImmediatePropagation();
                
                // Get and validate selection first
                var aContexts = that.getSelectedContexts();
                var aValidContexts = that.filterValidContexts(aContexts);
                
                if (aValidContexts.length === 0) {
                    if (aContexts.length === 0) {
                        MessageToast.show("Please select at least one record to process.");
                    } else {
                        MessageToast.show("Selected records have already been processed (GR number exists).");
                    }
                    return false;
                }
                
                // Show confirmation dialog with valid context count
                that.showConfirmationDialog(aValidContexts, function() {
                    console.log("✅ User confirmed - executing original FunctionImport");
                    that.executeOriginalFunctionImport(oDOMButton, originalClickHandlers, e, aValidContexts);
                });
                
                return false;
            });
            
            console.log("✅ FunctionImport button", index, "hijacked successfully");
        },

        // ===== CONTEXT VALIDATION =====
        getSelectedContexts: function() {
            var aSelectedContexts = [];
            console.log("🔍 Getting selected contexts...");
            
            try {
                // Method 1: Try through the main table
                var oTable = this.getView().byId("listReport");
                if (oTable && oTable.getTable) {
                    var oInnerTable = oTable.getTable();
                    if (oInnerTable && oInnerTable.getSelectedContexts) {
                        aSelectedContexts = oInnerTable.getSelectedContexts();
                        console.log("🔍 Method 1 contexts:", aSelectedContexts.length);
                    }
                }
                
                // Method 2: Try through extensionAPI
                if (aSelectedContexts.length === 0 && this.extensionAPI && this.extensionAPI.getSelectedContexts) {
                    aSelectedContexts = this.extensionAPI.getSelectedContexts();
                    console.log("🔍 Method 2 contexts:", aSelectedContexts.length);
                }
                
                // Method 3: Try SmartTable variations
                if (aSelectedContexts.length === 0) {
                    var aSmartTableIds = ["listReportSmartTable", "smartTable", "table"];
                    for (var i = 0; i < aSmartTableIds.length; i++) {
                        var oSmartTable = this.getView().byId(aSmartTableIds[i]);
                        if (oSmartTable && oSmartTable.getTable) {
                            var oInnerTable2 = oSmartTable.getTable();
                            if (oInnerTable2 && oInnerTable2.getSelectedContexts) {
                                aSelectedContexts = oInnerTable2.getSelectedContexts();
                                if (aSelectedContexts.length > 0) break;
                            }
                        }
                    }
                }
                
            } catch (error) {
                console.error("❌ Error getting selected contexts:", error);
            }
            
            console.log("📊 Final selected contexts count:", aSelectedContexts.length);
            return aSelectedContexts;
        },

        filterValidContexts: function(aContexts) {
            if (!aContexts || aContexts.length === 0) return [];
            
            var aValidContexts = aContexts.filter(function(oContext) {
                var oData = oContext.getObject();
                // Only include records that don't have GR number (unprocessed)
                return oData && (!oData.GrNumber || oData.GrNumber.trim() === '');
            });
            
            var filteredCount = aContexts.length - aValidContexts.length;
            if (filteredCount > 0) {
                console.log(`⚠️ Filtered out ${filteredCount} already processed records`);
            }
            
            return aValidContexts;
        },

        // ===== CONFIRMATION DIALOG =====
        showConfirmationDialog: function(aValidContexts, fnCallback) {
            console.log("🎯 showConfirmationDialog called!");
            
            var recordCount = aValidContexts.length;
            var sMessage = `Are you sure you want to process ${recordCount} selected ASN record${recordCount > 1 ? 's' : ''}?\n\n` +
                          "This action will:\n" +
                          "• Create Purchase Orders (PO)\n" +
                          "• Generate Goods Receipt (GR) documents\n" +
                          "• Update processing status\n\n" +
                          "This action cannot be undone.";
            
            MessageBox.confirm(sMessage, {
                icon: MessageBox.Icon.QUESTION,
                title: "Confirm Processing",
                actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                emphasizedAction: MessageBox.Action.YES,
                onClose: function(oAction) {
                    console.log("👤 User selected:", oAction);
                    if (oAction === MessageBox.Action.YES) {
                        if (fnCallback) {
                            fnCallback();
                        }
                    } else {
                        console.log("❌ User cancelled processing");
                        MessageToast.show("Processing cancelled");
                    }
                }
            });
        },

        // ===== FUNCTION IMPORT EXECUTION =====
        executeOriginalFunctionImport: function(oDOMButton, originalHandlers, originalEvent, aValidContexts) {
            console.log("⚡ executeOriginalFunctionImport called for", aValidContexts.length, "valid records");
            
            try {
                // Method 1: Try to trigger original handlers
                if (originalHandlers && originalHandlers.length > 0) {
                    console.log("🔄 Triggering", originalHandlers.length, "original handlers");
                    originalHandlers.forEach(function(handler) {
                        if (handler.handler) {
                            handler.handler.call(oDOMButton, originalEvent);
                        }
                    });
                } else {
                    // Method 2: Try to find the SAP UI5 control and trigger it
                    console.log("🔄 No original handlers, trying UI5 control trigger");
                    this.triggerUI5Control(oDOMButton);
                }
            } catch (error) {
                console.error("❌ Error executing original FunctionImport:", error);
                // Method 3: Direct fallback to OData call with validated contexts
                this.executeFunctionImportDirectly(aValidContexts);
            }
        },

        triggerUI5Control: function(oDOMButton) {
            try {
                var sControlId = oDOMButton.id;
                var oControl = sap.ui.getCore().byId(sControlId);
                
                if (oControl && oControl.firePress) {
                    console.log("✅ Found UI5 control, firing press event");
                    oControl.firePress();
                } else if (oControl && oControl.getParent) {
                    // Try parent control
                    var oParent = oControl.getParent();
                    if (oParent && oParent.firePress) {
                        console.log("✅ Found parent UI5 control, firing press event");
                        oParent.firePress();
                    } else {
                        console.log("❌ UI5 control not found, using direct OData call");
                        this.executeFunctionImportDirectly();
                    }
                } else {
                    console.log("❌ UI5 control not found, using direct OData call");
                    this.executeFunctionImportDirectly();
                }
            } catch (error) {
                console.error("❌ Error triggering UI5 control:", error);
                this.executeFunctionImportDirectly();
            }
        },

        executeFunctionImportDirectly: function(aValidContexts) {
            console.log("⚡ executeFunctionImportDirectly called");
            
            // Use validated contexts if provided, otherwise get fresh contexts
            var aContexts = aValidContexts || this.filterValidContexts(this.getSelectedContexts());
            console.log("📊 Processing contexts:", aContexts.length);
            
            if (!aContexts || aContexts.length === 0) {
                MessageToast.show("No valid records to process.");
                return;
            }

            var oModel = this.getView().getModel();
            if (!oModel) {
                MessageToast.show("OData model not available");
                return;
            }

            MessageToast.show("Processing " + aContexts.length + " record(s)...");
            
            var iProcessedCount = 0;
            var iErrorCount = 0;
            var iTotalRecords = aContexts.length;
            var that = this;

            // Process each selected record
            aContexts.forEach(function(oContext) {
                try {
                    var oEntityData = oContext.getObject();
                    console.log("🔄 Processing entity:", oEntityData);
                    
                    // Check if statusUpdate is enabled for this entity
                    if (oEntityData.statusUpdate_ac === false) {
                        console.warn("⚠️ statusUpdate not enabled for this entity");
                        iErrorCount++;
                        if (iProcessedCount + iErrorCount === iTotalRecords) {
                            that.finalizeFunctionImportExecution(iProcessedCount, iErrorCount);
                        }
                        return;
                    }
                    
                    // Prepare parameters as per metadata
                    var mParameters = {
                        "UploadId": oEntityData.UploadId,
                        "OicPtrip": oEntityData.OicPtrip,
                        "SalesOrder": oEntityData.SalesOrder
                    };
                    
                    console.log("📤 Calling statusUpdate with parameters:", mParameters);
                    
                    // Call the FunctionImport
                    oModel.callFunction("/statusUpdate", {
                        method: "POST",
                        urlParameters: mParameters,
                        success: function(oData) {
                            iProcessedCount++;
                            console.log("✅ FunctionImport success for:", oEntityData.OicPtrip);
                            
                            if (iProcessedCount + iErrorCount === iTotalRecords) {
                                that.finalizeFunctionImportExecution(iProcessedCount, iErrorCount);
                            }
                        },
                        error: function(oError) {
                            iErrorCount++;
                            console.error("❌ FunctionImport failed for:", oEntityData.OicPtrip, oError);
                            
                            if (iProcessedCount + iErrorCount === iTotalRecords) {
                                that.finalizeFunctionImportExecution(iProcessedCount, iErrorCount);
                            }
                        }
                    });
                    
                } catch (entityError) {
                    iErrorCount++;
                    console.error("❌ Error processing entity:", entityError);
                    if (iProcessedCount + iErrorCount === iTotalRecords) {
                        that.finalizeFunctionImportExecution(iProcessedCount, iErrorCount);
                    }
                }
            });
        },

        finalizeFunctionImportExecution: function(iSuccessCount, iErrorCount) {
            var sMessage = "Processing completed: " + iSuccessCount + " successful";
            if (iErrorCount > 0) {
                sMessage += ", " + iErrorCount + " failed";
            }
            
            MessageToast.show(sMessage);
            
            // Refresh the model and table
            this.refreshAfterProcessing();
        },

        refreshAfterProcessing: function() {
            var oModel = this.getView().getModel();
            if (oModel) {
                oModel.refresh();
            }
            
            // Clear selection
            this.clearTableSelection();
            
            // Refresh smart filter bar
            var oSmartFilterBar = this.getView().byId("listReportFilter");
            if (oSmartFilterBar && oSmartFilterBar.search) {
                oSmartFilterBar.search();
            }
            
            // Update row selectability after a delay to ensure data is refreshed
            var that = this;
            setTimeout(function() {
                that.updateRowSelectability();
            }, 1500);
        },

        clearTableSelection: function() {
            var oTable = this.getView().byId("listReport");
            if (oTable && oTable.getTable) {
                var oInnerTable = oTable.getTable();
                if (oInnerTable && oInnerTable.clearSelection) {
                    oInnerTable.clearSelection();
                }
            }
        },

        // ===== EXCEL UPLOAD FUNCTIONALITY =====
        openExcelUploadDialog: function(oEvent) {
            this.excelSheetsData = [];
            var oView = this.getView();

            if (!this.pDialog) {
                Fragment.load({
                    id: "excel_upload",
                    name: "zp2pasnexcel.p2p.ext.fragment.ExcelUpload",
                    type: "XML",
                    controller: this
                }).then((oDialog) => {
                    var oFileUploader = Fragment.byId("excel_upload", "uploadSet");
                    if (oFileUploader) {
                        oFileUploader.removeAllItems();
                    }
                    this.pDialog = oDialog;
                    this.pDialog.open();
                })
                .catch(error => {
                    console.error("Error loading fragment:", error);
                    MessageToast.show("Error loading upload dialog: " + error.message);
                });
            } else {
                var oFileUploader = Fragment.byId("excel_upload", "uploadSet");
                if (oFileUploader) {
                    oFileUploader.removeAllItems();
                }
                this.pDialog.open();
            }
        },

        onTempDownload: function (oEvent) {
            try {
                var templateData = [{
                    "Plant": "",
                    "Reference Document": "",
                    "Transaction Date": "",
                    "Material": "",
                    "Net Quantity": "",
                    "UOM UG6": "",
                    "Density": "",
                    "UOM LBG": "",
                    "Adjusted Quantity": "",
                    "UOM LB": "",
                    "P.O. #": "",
                    "Rail Car #": "",
                    "Ship To": "",
                    "Ship to City": "",
                    "Ship to State": "",
                    "Cross Sales Order #": ""
                }];

                const ws = XLSX.utils.json_to_sheet(templateData);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
                XLSX.writeFile(wb, 'ASN-Upload-Template.xlsx');

                MessageToast.show("ASN Template Downloaded Successfully!");

            } catch (error) {
                console.error("Error in template download:", error);
                MessageToast.show("Error downloading template: " + error.message);
            }
        },

        onUploadSet: function(oEvent) {
            if (!this.excelSheetsData.length) {
                MessageToast.show("Please select and upload an Excel file first");
                return;
            }

            var that = this;
            var oSource = oEvent.getSource();

            if (!this.extensionAPI) {
                this.callOdata();
                this.pDialog.close();
                return;
            }

            var fnAddMessage = function () {
                return new Promise((fnResolve, fnReject) => {
                    that.callOdata(fnResolve, fnReject);
                });
            };

            var mParameters = {
                sActionLabel: oSource.getText() || "Upload ASN Data"
            };

            this.extensionAPI.securedExecution(fnAddMessage, mParameters);
            this.pDialog.close();
        },

        onCloseDialog: function (oEvent) {
            if (this.pDialog) {
                this.pDialog.close();
            }
        },

        onBeforeUploadStart: function (oEvent) {
            console.log("ASN file upload starting...");
        },

        onUploadSetComplete: function (oEvent) {
            try {
                var oFileUploader = Fragment.byId("excel_upload", "uploadSet");
                if (!oFileUploader || !oFileUploader.getItems().length) {
                    MessageToast.show("No file uploaded");
                    return;
                }

                var oFile = oFileUploader.getItems()[0].getFileObject();
                var reader = new FileReader();
                var that = this;

                reader.onload = function(e) {
                    try {
                        let xlsx_content = e.target.result;
                        let workbook = XLSX.read(xlsx_content, { type: 'binary' });

                        if (!workbook.Sheets["Sheet1"]) {
                            MessageToast.show("Sheet1 not found in Excel file");
                            return;
                        }

                        var excelData = XLSX.utils.sheet_to_row_object_array(workbook.Sheets["Sheet1"]);

                        if (excelData.length === 0) {
                            MessageToast.show("No data found in Excel file");
                            return;
                        }

                        that.excelSheetsData = [excelData];

                        console.log("ASN Excel Data loaded:", excelData);
                        MessageToast.show("File uploaded successfully. " + excelData.length + " ASN records found.");

                    } catch (error) {
                        console.error("Error processing Excel file:", error);
                        MessageToast.show("Error processing Excel file: " + error.message);
                    }
                };

                reader.onerror = function(error) {
                    console.error("Error reading file:", error);
                    MessageToast.show("Error reading file");
                };

                reader.readAsBinaryString(oFile);

            } catch (error) {
                console.error("Error in upload complete:", error);
                MessageToast.show("Error processing upload: " + error.message);
            }
        },

        onItemRemoved: function (oEvent) {
            this.excelSheetsData = [];
            MessageToast.show("File removed");
        },

        // ===== HELPER FUNCTIONS =====
        formatDateDisplay: function(dateValue) {
            if (!dateValue) return "";
            
            var date = new Date(dateValue);
            if (isNaN(date.getTime())) return "";
            
            // Format as MM/dd/yyyy to match Excel input format
            var month = (date.getMonth() + 1).toString();
            var day = date.getDate().toString();
            var year = date.getFullYear().toString();
            
            return month + "/" + day + "/" + year;
        },

        parseDecimalValue: function(value) {
            if (value === undefined || value === null || value === "") return "0";
            var numValue = parseFloat(value);
            return isNaN(numValue) ? "0" : numValue.toString();
        },

        validateAndFormat: function(value, maxLength, upperCase = false) {
            if (!value) return "";
            var stringValue = String(value).trim();
            if (maxLength && stringValue.length > maxLength) {
                stringValue = stringValue.substring(0, maxLength);
            }
            return upperCase ? stringValue.toUpperCase() : stringValue;
        },

        /**
         * Formats various date inputs (Excel serial numbers, strings, Date objects)
         * into a valid JavaScript Date object for OData consumption.
         * @param {any} dateValue The raw date value from Excel or other sources
         * @returns {Date|null} A normalized Date object or null if invalid
         */
        formatDateForOData: function(dateValue) {
            if (!dateValue) return null;
            
            console.log("🗓️ Processing date value:", dateValue, "Type:", typeof dateValue);
            
            var parsedDate = null;
            
            // Handle Excel serial date numbers
            if (typeof dateValue === 'number') {
                // Excel serial date: days since 1900-01-01 (with leap year bug)
                var excelEpoch = new Date(1900, 0, 1);
                parsedDate = new Date(excelEpoch.getTime() + (dateValue - 2) * 24 * 60 * 60 * 1000);
                console.log("📊 Excel serial date converted:", parsedDate);
            }
            else if (typeof dateValue === 'string') {
                var trimmedValue = dateValue.trim();
                console.log("📝 Processing string date:", trimmedValue);
                
                // Handle MM/DD/YYYY or M/D/YYYY format - preserve original format
                var datePattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
                var match = trimmedValue.match(datePattern);
                if (match) {
                    var month = parseInt(match[1], 10) - 1; // JavaScript months are 0-indexed
                    var day = parseInt(match[2], 10);
                    var year = parseInt(match[3], 10);
                    
                    console.log("📅 Parsed MM/DD/YYYY - Month:", month + 1, "Day:", day, "Year:", year);
                    
                    // Create date but ensure it represents the correct date without timezone shift
                    // Use local time to avoid UTC conversion issues
                    parsedDate = new Date(year, month, day, 12, 0, 0, 0); // Set to noon to avoid DST issues
                }
                // Handle YYYY-MM-DD format
                else if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedValue)) {
                    var parts = trimmedValue.split('-');
                    parsedDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0, 0);
                    console.log("📅 Parsed ISO format:", parsedDate);
                }
                // Handle DD/MM/YYYY format (European)
                else if (/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.test(trimmedValue)) {
                    var parts = trimmedValue.split('/');
                    // Assume DD/MM/YYYY if day > 12
                    if (parseInt(parts[0], 10) > 12) {
                        parsedDate = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10), 12, 0, 0, 0);
                        console.log("📅 Parsed DD/MM/YYYY format:", parsedDate);
                    } else {
                        // Default to MM/DD/YYYY
                        parsedDate = new Date(parseInt(parts[2], 10), parseInt(parts[0], 10) - 1, parseInt(parts[1], 10), 12, 0, 0, 0);
                        console.log("📅 Parsed MM/DD/YYYY format:", parsedDate);
                    }
                }
                else {
                    // Try generic date parsing as last resort
                    parsedDate = new Date(trimmedValue);
                    console.log("📅 Generic date parsing:", parsedDate);
                }
            } else {
                // Handle Date objects or other types
                parsedDate = new Date(dateValue);
                console.log("📅 Direct date conversion:", parsedDate);
            }
            
            // Validate the parsed date
            if (!parsedDate || isNaN(parsedDate.getTime())) {
                console.warn("❌ Invalid date value:", dateValue, "Parsed as:", parsedDate);
                return null;
            }
            
            // Reset time to avoid any time-related issues
            parsedDate.setHours(0, 0, 0, 0);
            
            console.log("✅ Final parsed date:", parsedDate, "Local String:", parsedDate.toDateString());
            return parsedDate;
        },

        callOdata: function (fnResolve, fnReject) {
            try {
                var oModel = this.getView().getModel();
                var that = this;

                if (!oModel) {
                    MessageToast.show("OData model not available");
                    if (fnReject) fnReject(new Error("OData model not available"));
                    return;
                }
                if (!this.excelSheetsData.length || !this.excelSheetsData[0].length) {
                    MessageToast.show("No data to upload");
                    if (fnReject) fnReject(new Error("No data to upload"));
                    return;
                }

                var dataToUpload = this.excelSheetsData[0];
                var successCount = 0;
                var errorCount = 0;
                var totalRecords = dataToUpload.length;
                MessageToast.show("Starting upload of " + totalRecords + " ASN records...");
                var correctEntitySet = "AsnRecords";

                dataToUpload.forEach((value, index) => {
                    try {
                        var payload = {
                            "Plant": that.validateAndFormat(value["Plant"], 4, true),
                            "OicPtrip": that.validateAndFormat(value["Reference Document"], 20),
                            "TransactionDate": that.formatDateForOData(value["Transaction Date"]),
                            "Material": that.validateAndFormat(value["Material"], 18, true),
                            "NetQuantity": that.parseDecimalValue(value["Net Quantity"]),
                            "UomUg6": that.validateAndFormat(value["UOM UG6"], 3),
                            "Density": that.parseDecimalValue(value["Density"]),
                            "UomLbg": that.validateAndFormat(value["UOM LBG"], 3),
                            "AdjustedQuantity": that.parseDecimalValue(value["Adjusted Quantity"]),
                            "UomLb": that.validateAndFormat(value["UOM LB"], 3),
                            "PoNumber": that.validateAndFormat(value["P.O. #"], 10, true),
                            "RailCar": that.validateAndFormat(value["Rail Car #"], 20),
                            "ShipTo": that.validateAndFormat(value["Ship To"], 10),
                            "ShipToCity": that.validateAndFormat(value["Ship to City"], 40),
                            "ShipToState": that.validateAndFormat(value["Ship to State"], 3),
                            "CrossSalesOrder": that.validateAndFormat(value["Cross Sales Order #"], 10, true),
                            "ExcelRowNumber": (index + 1)
                        };

                        oModel.create("/" + correctEntitySet, payload, {
                            success: function(result) {
                                successCount++;
                                if (successCount + errorCount === totalRecords) {
                                    that.finalizeUpload(successCount, errorCount, fnResolve, oModel);
                                }
                            },
                            error: function(error) {
                                errorCount++;
                                var errorMsg = "Error at row " + (index + 1);
                                try {
                                    if (error.responseJSON && error.responseJSON.error && error.responseJSON.error.message) {
                                        errorMsg += ": " + error.responseJSON.error.message.value;
                                    } else if (error.responseText) {
                                        var errorData = JSON.parse(error.responseText);
                                        if (errorData.error && errorData.error.message) {
                                            errorMsg += ": " + errorData.error.message.value;
                                        }
                                    }
                                } catch (parseError) {
                                    errorMsg += ": " + (error.statusText || "Unknown error");
                                }
                                MessageToast.show(errorMsg);
                                if (successCount + errorCount === totalRecords) {
                                    that.finalizeUpload(successCount, errorCount, fnResolve, oModel);
                                }
                            }
                        });

                    } catch (recordError) {
                        errorCount++;
                        MessageToast.show("Error processing row " + (index + 1) + ": " + recordError.message);
                        if (successCount + errorCount === totalRecords) {
                            that.finalizeUpload(successCount, errorCount, fnResolve, oModel);
                        }
                    }
                });

            } catch (error) {
                MessageToast.show("Error uploading data: " + error.message);
                if (fnReject) fnReject(error);
            }
        },

        finalizeUpload: function(successCount, errorCount, fnResolve, oModel) {
            var message = "Upload completed: " + successCount + " successful, " + errorCount + " failed";
            MessageToast.show(message);
            if (fnResolve) fnResolve();
            if (oModel) oModel.refresh();

            var oSmartFilterBar = this.getView().byId("listReportFilter");
            if (oSmartFilterBar && oSmartFilterBar.search) {
                oSmartFilterBar.search();
            }
            
            // Update row selectability after upload
            var that = this;
            setTimeout(function() {
                that.updateRowSelectability();
            }, 1000);
        }
    };
});