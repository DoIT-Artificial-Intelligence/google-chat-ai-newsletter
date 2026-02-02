function runWeeklyReport() {
  const today = new Date();
  const format = (d) => Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const startObj = new Date(); startObj.setDate(today.getDate() - 8);
  const endObj = new Date(); endObj.setDate(today.getDate() - 1);
  const startDate = format(startObj);
  const endDate = format(endObj);
  const prompt = `
    Return three articles and their citations for the latest in {{ TOPIC }} in the public sector from ${startDate} - ${endDate}?
    The articles should be very specific to the federal government, a state government or a city government. 
    Avoid articles that talk in large terms about the importance of {{ TOPIC }}.
  `;
  postGeminiToSpace(prompt);
}

/**
 * Posts a Gemini response to a Google Chat Space based on a prompt.
 * Requires 'GEMINI_API_KEY' and 'WEBHOOK_URL' in Script Properties.
 * * @param {string} prompt - The text prompt to send to Gemini.
 */
function postGeminiToSpace(prompt) {
  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty('GEMINI_API_KEY');
  const webhookUrl = props.getProperty('WEBHOOK_URL');
  if (!apiKey || !webhookUrl) {
    console.error("Missing Script Properties: Ensure GEMINI_API_KEY and WEBHOOK_URL are set.");
    return;
  }

  const modelId = "gemini-3-flash-preview";
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:streamGenerateContent?key=${apiKey}`;
  const payload = {
    "contents": [{ "role": "user", "parts": [{ "text": prompt }] }],
    "generationConfig": { "thinkingConfig": { "thinkingLevel": "HIGH" } },
    "tools": [{ "googleSearch": {} }, { "urlContext": {} }]
  };
  const options = {
    "method": "post",
    "contentType": "application/json",
    "payload": JSON.stringify(payload),
    "muteHttpExceptions": true
  };
  try {
    console.log("▶️ Calling Gemini...");
    const response = UrlFetchApp.fetch(apiUrl, options);
    if (response.getResponseCode() !== 200) {
      throw new Error(`Gemini API Error: ${response.getContentText()}`);
    }
    // The API returns a JSON array of chunks. We must join the text parts.
    const jsonArray = JSON.parse(response.getContentText());
    let finalOutput = "";
    if (Array.isArray(jsonArray)) {
      jsonArray.forEach(chunk => {
        if (chunk.candidates?.[0]?.content?.parts) {
          chunk.candidates[0].content.parts.forEach(part => {
            if (part.text) finalOutput += part.text;
          });
        }
      });
    }
    if (finalOutput) {
      console.log("▶️ Posting to Google Chat...");
      const chatOptions = {
        "method": "post",
        "contentType": "application/json",
        "payload": JSON.stringify({ "text": finalOutput }),
        "muteHttpExceptions": true
      };
      UrlFetchApp.fetch(webhookUrl, chatOptions);
      console.log("Success.");
    } else {
      console.log("Gemini returned no text content.");
    }

  } catch (e) {
    console.error("Error in postGeminiToSpace:", e);
  }
}
