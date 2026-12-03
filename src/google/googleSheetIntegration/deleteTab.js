import { sheets, auth, spreadsheetId } from '../auth.js';

/**
 * Deletes a tab (sheet) from the spreadsheet by its numeric sheet id.
 * Used to clean up a half-created daily report tab when a run fails.
 *
 * @param {number|string} sheetId - The id of the tab to delete.
 * @param {Object} [sheetsInstance] - Injected Sheets client (for tests).
 * @returns {Promise<Object>} The batchUpdate response.
 */
export const deleteTab = async (sheetId, sheetsInstance) => {
  const sheetsAPI = sheetsInstance || sheets;
  const authToUse = (sheetsInstance && sheetsInstance.auth) || auth;
  const spreadsheetIdToUse =
    (sheetsInstance && sheetsInstance.spreadsheetId) || spreadsheetId;

  return sheetsAPI.spreadsheets.batchUpdate({
    auth: authToUse,
    spreadsheetId: spreadsheetIdToUse,
    requestBody: { requests: [{ deleteSheet: { sheetId } }] },
  });
};
