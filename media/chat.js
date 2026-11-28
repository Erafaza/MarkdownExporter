(function () {
  const vscode = acquireVsCodeApi();
  const messagesEl = document.getElementById('messages');
  const formEl = document.getElementById('input-form');
  const inputEl = document.getElementById('prompt-input');

  let activeCard = null;

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addMessage(text, type) {
    const div = document.createElement('div');
    div.className = `msg ${type}`;
    div.textContent = text;
    messagesEl.appendChild(div);
    scrollToBottom();
    return div;
  }

  function makeBtn(label, onClick, options = {}) {
    const btn = document.createElement('button');
    btn.className = options.active ? 'active-pill' : 'secondary';
    btn.textContent = label;
    btn.disabled = Boolean(options.disabled);
    btn.addEventListener('click', onClick);
    return btn;
  }

  function renderPreviewCard(card, data) {
    card.innerHTML = '';

    // Compact top summary (no long diagnosis list below)
    const summary = document.createElement('div');
    summary.className = 'summary-bar';
    summary.innerHTML =
      `<strong>${data.totalFiles}</strong> file(s) &rarr; <strong>${data.outputCount}</strong> .md file(s)<br>` +
      `Output: <code>${data.displayOutputDir}</code>`;
    card.appendChild(summary);

    // Row 1: Export mode controls (All / Subfolder / Each / Split)
    const modeBar = document.createElement('div');
    modeBar.className = 'toolbar';

    const modes = [
      { id: 'all', label: 'All (Root)' },
      { id: 'subfolder', label: 'Subfolder' },
      { id: 'each', label: 'Each' },
      { id: 'split', label: 'Split' },
    ];

    for (const m of modes) {
      modeBar.appendChild(
        makeBtn(
          m.label,
          () => vscode.postMessage({ type: 'setMode', mode: m.id }),
          { active: data.mode === m.id }
        )
      );
    }

    if (data.mode === 'split') {
      const splitInput = document.createElement('input');
      splitInput.type = 'number';
      splitInput.min = '2';
      splitInput.max = '50';
      splitInput.value = String(data.splitCount || 2);
      splitInput.className = 'split-input';
      splitInput.title = 'Number of split Markdown files';
      splitInput.addEventListener('change', () => {
        const val = parseInt(splitInput.value, 10);
        if (!Number.isNaN(val) && val >= 2) {
          vscode.postMessage({ type: 'setSplitCount', splitCount: val });
        }
      });
      modeBar.appendChild(splitInput);
    }
    card.appendChild(modeBar);

    // Row 2: Tree actions (/all, /reset, /undo, /redo, /hide, Tree in MD, Folder)
    const toolBar = document.createElement('div');
    toolBar.className = 'toolbar';

    toolBar.appendChild(makeBtn('/all', () => vscode.postMessage({ type: 'slash', command: 'all' })));
    toolBar.appendChild(makeBtn('/reset', () => vscode.postMessage({ type: 'slash', command: 'reset' })));
    toolBar.appendChild(makeBtn('/undo', () => vscode.postMessage({ type: 'slash', command: 'undo' }), { disabled: !data.canUndo }));
    toolBar.appendChild(makeBtn('/redo', () => vscode.postMessage({ type: 'slash', command: 'redo' }), { disabled: !data.canRedo }));
    toolBar.appendChild(
      makeBtn(
        data.hideNonCode ? '/hide: ON' : '/hide',
        () => vscode.postMessage({ type: 'slash', command: 'hide' }),
        { active: data.hideNonCode }
      )
    );
    toolBar.appendChild(
      makeBtn(
        data.includeTree ? 'Tree: ON' : 'Tree: OFF',
        () => vscode.postMessage({ type: 'toggleTreeInMd' }),
        { active: data.includeTree }
      )
    );
    toolBar.appendChild(makeBtn('Folder', () => vscode.postMessage({ type: 'chooseFolder' })));
    card.appendChild(toolBar);

    // Large Interactive ASCII tree (green highlight fits character length only)
    const treeBox = document.createElement('div');
    treeBox.className = 'tree-box';

    const rootEl = document.createElement('div');
    rootEl.className = 'tree-root';
    rootEl.textContent = `${data.workspaceName}/`;
    treeBox.appendChild(rootEl);

    for (const row of data.treeRows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'tree-row';

      const prefixSpan = document.createElement('span');
      prefixSpan.className = 'tree-prefix';
      prefixSpan.textContent = row.prefix;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'tree-name';
      if (row.isFolder) {
        nameSpan.classList.add('folder');
      }
      if (row.isSelected) {
        nameSpan.classList.add('selected');
      } else if (row.isPartial) {
        nameSpan.classList.add('partial');
      }
      nameSpan.textContent = row.name;

      rowEl.appendChild(prefixSpan);
      rowEl.appendChild(nameSpan);
      rowEl.title = row.isFolder
        ? `Toggle all files in ${row.relativePath}`
        : `Toggle ${row.relativePath}`;

      rowEl.addEventListener('click', () => {
        vscode.postMessage({
          type: row.isFolder ? 'toggleFolder' : 'toggleFile',
          path: row.relativePath,
        });
      });

      treeBox.appendChild(rowEl);
    }
    card.appendChild(treeBox);

    // Confirm / Cancel actions
    const actions = document.createElement('div');
    actions.className = 'actions';

    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'primary';
    confirmBtn.textContent = 'Confirm Export';
    confirmBtn.disabled = data.totalFiles === 0;

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'secondary';
    cancelBtn.textContent = 'Cancel';

    confirmBtn.addEventListener('click', () => {
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      activeCard = null;
      vscode.postMessage({ type: 'confirm' });
    });

    cancelBtn.addEventListener('click', () => {
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      activeCard = null;
      vscode.postMessage({ type: 'cancel' });
    });

    actions.appendChild(confirmBtn);
    actions.appendChild(cancelBtn);
    card.appendChild(actions);
  }

  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = inputEl.value.trim();
    if (!text) {
      return;
    }
    addMessage(text, 'user');
    inputEl.value = '';
    vscode.postMessage({ type: 'prompt', text });
  });

  window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.type) {
      case 'info':
        addMessage(msg.text, 'bot');
        break;
      case 'error':
        addMessage(msg.text, 'bot error');
        break;
      case 'preview': {
        const card = document.createElement('div');
        card.className = 'msg bot';
        renderPreviewCard(card, msg.data);
        messagesEl.appendChild(card);
        activeCard = card;
        scrollToBottom();
        break;
      }
      case 'updatePreview': {
        if (activeCard) {
          renderPreviewCard(activeCard, msg.data);
        }
        break;
      }
      case 'result': {
        const div = document.createElement('div');
        div.className = 'msg bot';
        div.innerHTML = `<strong>Export Complete (${msg.elapsedMs} ms)</strong>`;
        const ul = document.createElement('ul');
        ul.className = 'plan-list';
        for (const file of msg.files) {
          const li = document.createElement('li');
          li.textContent = file;
          ul.appendChild(li);
        }
        div.appendChild(ul);
        messagesEl.appendChild(div);
        scrollToBottom();
        break;
      }
    }
  });

  addMessage(
    'Type /start to scan your workspace and open the interactive ASCII tree.\nCommands: /start, /all, /reset, /undo, /redo, /hide',
    'bot'
  );
})();