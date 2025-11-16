document.addEventListener('DOMContentLoaded', function() {
  // Render all open tabs with checkboxes for selection
  async function renderTabsList() {
    const tabsListDiv = document.getElementById('tabs-list');
    tabsListDiv.textContent = 'Loading tabs...';
    let tabs = await chrome.tabs.query({currentWindow: true});
    let html = '';
    tabs.forEach(tab => {
      html += `
        <label style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;">
          <span style="flex-grow:1;overflow:hidden;text-overflow:ellipsis;">${tab.title || tab.url}</span>
          <input type="checkbox" class="tab-checkbox" value="${tab.id}">
        </label>
      `;
    });
    tabsListDiv.innerHTML = html;
  }

  // Close duplicate tabs
  document.getElementById('close-duplicates').addEventListener('click', async () => {
    let tabs = await chrome.tabs.query({});
    let seen = new Set();
    let duplicates = [];
    tabs.forEach(tab => {
      if (seen.has(tab.url)) {
        duplicates.push(tab.id);
      } else {
        seen.add(tab.url);
      }
    });
    chrome.tabs.remove(duplicates, () => {
      document.getElementById('status').textContent = 'Closed ' + duplicates.length + ' duplicates.';
      renderTabsList();
    });
  });

  // Save current tab session
  document.getElementById('save-session').addEventListener('click', async () => {
    let tabs = await chrome.tabs.query({});
    let urls = tabs.map(tab => tab.url);
    chrome.storage.local.set({tabSession: urls}, () => {
      document.getElementById('status').textContent = 'Session saved!';
    });
  });

  // Restore saved tab session
  document.getElementById('restore-session').addEventListener('click', async () => {
    chrome.storage.local.get(['tabSession'], (result) => {
      if (result.tabSession) {
        result.tabSession.forEach(url => {
          chrome.tabs.create({url});
        });
        document.getElementById('status').textContent = 'Session restored!';
      } else {
        document.getElementById('status').textContent = 'No session found.';
      }
    });
  });

  // Group tabs selected by checkboxes with user-defined label and color
  document.getElementById('group-tabs-btn').addEventListener('click', async () => {
    const groupName = document.getElementById('group-name-input').value.trim();
    const groupColor = document.getElementById('group-color').value;
    // Get selected tabs
    const checked = Array.from(document.querySelectorAll('.tab-checkbox:checked'));
    if (!groupName) {
      document.getElementById('status').textContent = 'Please enter a group name.';
      return;
    }
    if (checked.length === 0) {
      document.getElementById('status').textContent = 'Please select tabs to group.';
      return;
    }
    const tabIds = checked.map(x => Number(x.value));
    chrome.tabs.group({tabIds: tabIds}, async (groupId) => {
      await chrome.tabGroups.update(groupId, {
        title: groupName,
        color: groupColor
      });
      // Save group info for management later
      chrome.storage.local.get(['tabGroups'], (result) => {
        const tabGroups = result.tabGroups || {};
        tabGroups[groupId] = { title: groupName, color: groupColor };
        chrome.storage.local.set({tabGroups}, () => {
          document.getElementById('status').textContent = `Grouped selected tabs as "${groupName}" (${groupColor}).`;
          renderTabsList();
          listGroups();
        });
      });
    });
  });

  // Display tab groups for management
  async function listGroups() {
    chrome.storage.local.get(['tabGroups'], async (result) => {
      const tabGroups = result.tabGroups || {};
      const tabGroupsAPI = await chrome.tabGroups.query({});
      let html = '<h4>Tab Groups:</h4>';
      if (!tabGroupsAPI.length) {
        html += '<p>No tab groups found.</p>';
      } else {
        tabGroupsAPI.forEach(g => {
          html += `
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="color:${g.color};font-weight:500;">${g.title || '(No label)'}</span>
              <button data-id="${g.id}" class="ungroup-btn" style="background:#e85151;color:#fff;padding:6px 14px;border:none;border-radius:5px;font-size:13px;cursor:pointer;">Ungroup</button>
            </div>
          `;
        });
      }
      document.getElementById('groups-list').innerHTML = html;
      // Bind ungroup buttons to actually ungroup tabs (not delete/close)
      document.querySelectorAll('.ungroup-btn').forEach(btn => {
        btn.onclick = function() {
          const id = Number(this.dataset.id);
          chrome.tabs.query({groupId: id}, (tabs) => {
            if (tabs.length > 0) {
              const tabIds = tabs.map(tab => tab.id);
              chrome.tabs.ungroup(tabIds, () => {
                document.getElementById('status').textContent = 'Tab group ungrouped.';
                renderTabsList();
                listGroups();
              });
            } else {
              document.getElementById('status').textContent = 'No tabs to ungroup.';
              listGroups();
            }
          });
          // Remove from label list
          chrome.storage.local.get(['tabGroups'], (result) => {
            const tabGroups = result.tabGroups || {};
            delete tabGroups[id];
            chrome.storage.local.set({tabGroups}, listGroups);
          });
        };
      });
    });
  }

  // Initial load: show tabs & tab groups
  renderTabsList();
  listGroups();
});
