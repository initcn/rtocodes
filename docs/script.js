const selectState = document.getElementById("selectState");
const rtoTableBody = document.getElementById("rtoTableBody");
const stateDataCache = {};
let statesarray = [];

// Populate the State Dropdown
function populateDropdown(statesarray) {
  const select = document.getElementById("selectState");
  statesarray.forEach((state) => {
    select.innerHTML += `<option value="${state.Code}">${state.State}</option>`;
  });
}

// Fetch states list on load
async function fetchStates(statesfile) {
  try {
    const response = await fetch(statesfile);
    const data = await response.json();
    statesarray = data;
    populateDropdown(data);
  } catch (error) {
    console.error("Error fetching states:", error);
  }
}

// Fetch RTO data handling "All" or a specific state
async function fetchDataForSelectedStates(selectedState) {
  try {
    if (selectedState === "All") {
      const fetchPromises = statesarray.map(async (state) => {
        if (!stateDataCache.hasOwnProperty(state.Code)) {
          const response = await fetch(`json/${state.Code}.json`);
          stateDataCache[state.Code] = await response.json();
        }
        // Deep copy right away to prevent mutating the shared cache
        return JSON.parse(JSON.stringify(stateDataCache[state.Code]));
      });
      
      const combinedData = await Promise.all(fetchPromises);
      
      // Merging data from all states
      return combinedData.reduce((acc, curr) => {
        const modifiedDistricts = {};
        // Create a unique prefix based on state name to prevent collision
        const statePrefix = curr.State ? curr.State.substring(0, 3).toUpperCase().replace(/\s/g, '') : "ST";
        
        curr.rto_rows.forEach(row => {
            const oldDistId = row[0];
            const newDistId = `${statePrefix}_${oldDistId}`;
            // Map the old district name to the new safe ID
            modifiedDistricts[newDistId] = curr.districts[oldDistId] || "N/A";
            row[0] = newDistId; // Update the row with the new collision-safe ID
        });
        
        acc.rto_rows = acc.rto_rows.concat(curr.rto_rows);
        acc.districts = { ...acc.districts, ...modifiedDistricts };
        return acc;
      }, { districts: {}, rto_rows: [] });
      
    } else {
      if (!stateDataCache.hasOwnProperty(selectedState)) {
        const response = await fetch(`json/${selectedState}.json`);
        stateDataCache[selectedState] = await response.json();
      }
      // Deep copy to prevent mutating the cache
      return JSON.parse(JSON.stringify(stateDataCache[selectedState])); 
    }
  } catch (error) {
    console.error(`Error fetching data for ${selectedState}:`, error);
    return { districts: {}, rto_rows: [] };
  }
}

// Print data to the HTML Table
async function printRTOData(data) {
  let tableHTML = "";
  
  data.rto_rows.forEach((row) => {
    const distID = row[0];
    const code = row[1];
    const office = row[2];
    
    // Look up human-readable name from the districts object
    const districtName = data.districts[distID] || "N/A";
    
    // Exactly 3 cells to match the updated <thead>
    tableHTML += `<tr>
      <td>${code}</td>
      <td>${office}</td>
      <td>${districtName}</td>
    </tr>`;
  });
  
  rtoTableBody.innerHTML = tableHTML;
}

// Triggered when dropdown changes
async function loadRTOData(selectedState) {
  try {
    const data = await fetchDataForSelectedStates(selectedState);
    document.getElementById("searchInput").value = "";
    rtoTableBody.innerHTML = "";
    printRTOData(data);
  } catch (error) {
    console.error("Error loading RTO data:", error);
  }
  sortTable(0);
}

// Sort the table logically (handles letters and numbers like TN01, TN10 properly)
function sortTable(columnIndex) {
  const tableBody = document.getElementById("rtoTableBody");
  const rows = Array.from(tableBody.querySelectorAll("tr"));
  rows.sort((a, b) => {
    const aValue = a.cells[columnIndex].textContent.trim();
    const bValue = b.cells[columnIndex].textContent.trim();
    
    // If sorting by Code (Column 0) do the alpha-numeric split sort
    if (columnIndex === 0) {
      const compareAlphabet = aValue.substring(0, 2).localeCompare(bValue.substring(0, 2));
      if (compareAlphabet !== 0) return compareAlphabet;
      const aNumber = parseInt(aValue.substring(2)) || 0;
      const bNumber = parseInt(bValue.substring(2)) || 0;
      return aNumber - bNumber;
    } 
    
    // Standard string sort for Office and District columns
    return aValue.localeCompare(bValue);
  });
  rows.forEach((row) => tableBody.appendChild(row));
}

// --- Search Functionality ---
function searchTable(inputId) {
  const input = document.getElementById(inputId).value.toUpperCase();
  const rows = document.querySelectorAll("#rtoTableBody tr");
  
  rows.forEach((row) => {
    const cells = Array.from(row.querySelectorAll("td"));
    const found = cells.some((cell) => cell.textContent.toUpperCase().includes(input));
    row.style.display = found ? "" : "none";
  });
}

// --- CSV Download Functionality ---
function downloadAsCSV(selectedState) {
  const table = document.getElementById("rtoTable");
  let csv = "";
  
  // Extract Headers
  const headers = Array.from(table.querySelectorAll("thead th")).map(
    (th) => `"${th.textContent.trim().replace(/"/g, '""')}"`
  );
  csv += headers.join(",") + "\n";

  // Extract Visible Rows (ignores rows hidden by the search filter)
  const visibleRows = Array.from(table.querySelectorAll("#rtoTableBody tr")).filter(
    (row) => row.style.display !== "none"
  );

  if (visibleRows.length === 0) {
    alert("No data available to download.");
    return;
  }

  for (const row of visibleRows) {
    const cells = Array.from(row.querySelectorAll("td")).map(
      (td) => `"${td.textContent.trim().replace(/"/g, '""')}"`
    );
    csv += cells.join(",") + "\n";
  }

  // Create Blob and trigger download
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const fileName = selectedState === "All" ? "All_States_RTO" : `${selectedState}_RTO`;
  
  link.href = window.URL.createObjectURL(blob);
  link.download = `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Initial Call to load states on page load
fetchStates("States.json");