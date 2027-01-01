/**
 * Browser half of the KeyNav bundle.
 *
 * Seven behaviours, nine commands (seven editable, two fixed local inputs),
 * plus the fixed Alt+Home/Alt+End session jumps:
 *
 *   Ctrl+↑ / Ctrl+↓  move the selection inside the plugin area — the sidebar's
 *                    panel rows, with the Conversation as the first stop.
 *   Alt+↑  / Alt+↓   move through the session area, one Session per press.
 *   Alt+Home/End     jump to the first or last Session across all workspaces.
 *   Ctrl+J           put the caret back in the current Session's input box.
 *   ↑ / ↓            recall older/newer sent messages while the composer is empty.
 *   Ctrl+M           open DSH's official model selector; the pick is then written
 *                    to every other unarchived session across all workspaces.
 *   Ctrl+F           open the in-conversation find bar; Enter jumps between matches.
 *
 * The arrow commands declare Desktop defaults only: the shortcut service
 * reserves bare arrow keys for text editing on Web/Linux, so such a default
 * would be rejected at registration. Ctrl+J keeps a Web default; Ctrl+M and
 * Ctrl+F use Ctrl+Alt+M / Ctrl+Alt+F on Web for the same browser-reservation
 * reason.
 *
 * Every editable command resolves its target in `resolve` and acts in `run`,
 * which is the contract the shortcut service expects.
 *
 * No Harness Client package is imported: React and its hooks come from the
 * browser module table, every colour is a host theme token, and the small
 * component-local stylesheet is rendered as an element so unmounting removes it.
 */
window.__ModuleLoader__.load({
  id: 'dsh-keynav',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useSyncExternalStore, useEffect, useRef } = React

    /** Dictionary namespace owned by this plugin. */
    const NS = 'keynav'
    /** Id shared by the sidebar row and the main panel it opens. */
    const PANEL_ID = 'keynav'
    /** Stable empty catalog so `useSyncExternalStore` never sees a fresh array. */
    const EMPTY_CATALOG = Object.freeze([])

    /**
     * Conversation find-bar state, shared by the shortcut and the dock entry.
     * The query, hit list and caret live here so dock remounts (the
     * conversation re-renders around the bar) cannot lose them.
     */
    const findBarState = { listeners: new Set(), snapshot: Object.freeze({ open: false, request: 0, query: '', sessionId: undefined, status: '' }) }
    let findFocusHandled = -1
    let findCaret = [0, 0]
    let findHighlighted = false
    let findMark
    let findUserTookOver = false
    let findSelection
    let findPaintToken = 0
    let findRepaintTimer
    let findInputFocus
    let findHitIndex = -1
    let findHitQuery = ''
    function subscribeFindBar(listener) {
      findBarState.listeners.add(listener)
      return () => { findBarState.listeners.delete(listener) }
    }
    function findSnapshot() {
      return findBarState.snapshot
    }
    function setFindBarOpen(open, sessionId) {
      const previous = findBarState.snapshot
      findBarState.snapshot = Object.freeze({
        open,
        request: previous.request + 1,
        query: previous.query,
        sessionId: sessionId === undefined ? previous.sessionId : sessionId,
        status: open ? '' : previous.status,
      })
      for (const listener of findBarState.listeners) listener()
    }
    function setFindQuery(query) {
      const previous = findBarState.snapshot
      if (previous.query === query) return
      findBarState.snapshot = Object.freeze({ open: previous.open, request: previous.request, query, sessionId: previous.sessionId, status: previous.status })
      for (const listener of findBarState.listeners) listener()
    }
    function setFindStatus(status) {
      const previous = findBarState.snapshot
      if (previous.status === status) return
      findBarState.snapshot = Object.freeze({ open: previous.open, request: previous.request, query: previous.query, sessionId: previous.sessionId, status })
      for (const listener of findBarState.listeners) listener()
    }


    const PANEL_PREVIOUS = 'keynav.panel.previous'
    const PANEL_NEXT = 'keynav.panel.next'
    const SESSION_PREVIOUS = 'keynav.session.previous'
    const SESSION_NEXT = 'keynav.session.next'
    const FOCUS_INPUT = 'keynav.focus'
    const MESSAGE_PREVIOUS = 'keynav.message.previous'
    const MESSAGE_NEXT = 'keynav.message.next'
    const MODEL_SELECT = 'keynav.model.select'
    const CONVERSATION_SEARCH = 'keynav.conversation.search'

    const zh = {
      panel: '键盘导航',
      title: '键盘导航',
      subtitle: '用方向键在插件区和跨工作区的全部会话之间移动，按 Ctrl+J 回到输入框；空输入框 ↑/↓ 召回已发送消息，Ctrl+M 选择模型（对全部工作区生效）。可改键位都能在「设置 → 通用 → 快捷键」里调整。',
      sectionPanels: '插件区',
      sectionSessions: '会话区 · 已展开的工作区',
      sectionInput: '输入框',
      sectionMessages: '消息历史',
      sectionModel: '模型',
      panelPrevious: '上一个（含会话）',
      panelNext: '下一个',
      sessionPrevious: '上一个会话',
      sessionNext: '下一个会话',
      focusInput: '聚焦会话输入框',
      messagePrevious: '上一条已发送消息',
      messageNext: '下一条已发送消息',
      modelSelect: '打开模型选择器',
      historyHint: '输入框为空时按 ↑ 调出最近发送的消息，继续按 ↑ 向前；↓ 向后，越过最新一条后恢复空白。只召回当前已加载历史中的文字，不恢复图片或附件。',
      modelUnavailable: '模型选择器当前不可用',
      sectionGlobal: '全局',
      globalToggle: '显示/隐藏 DSH 窗口',
      globalNote: '由 Host 注册的 Windows 全局热键，窗口失焦时也能用。这是插件默认值；在 cordis.patch.yml 的 config.hotkey 中修改后，本页不会自动跟随。',
      sessionFirst: '第一个会话',
      sessionLast: '最后一个会话',
      firstLastNote: '会话区跳转用 Alt+Home / Alt+End（不进折叠的工作区）：DSH 的快捷键目录不支持 Home/End，因此这两项是固定的本地按键，不能改绑。',
      modelAll: '已对全部工作区会话生效',
      modelPartial: '模型已切换到当前会话，其它会话有未切换的',
      modelHint: 'Ctrl+M 选中模型后，同一选择会写入全部工作区的其它未归档会话（含空白新会话），子会话不受影响。',
      sectionSearch: '对话搜索',
      conversationSearch: '搜索当前对话',
      searchHint: 'Ctrl+F 在当前对话下打开查找条：输入关键词后按回车跳到第一处命中，继续按回车下一处，Shift+回车上一处，Esc 关闭。只搜当前已渲染出来的内容，往上翻过的历史需先滚动加载出来。',
      findPlaceholder: '搜索当前对话…',
      findNotFound: '无结果',
      findPrevious: '上一个匹配',
      findNext: '下一个匹配',
      findClose: '关闭查找条',
      sessionMessagePrevious: '上一个绿点对话（未读）',
      sessionMessageNext: '下一个绿点对话（未读）',
      messageSessionHint: 'Shift+↑/↓ 跳侧栏里带绿色未读点的对话（跨已展开的工作区，不跳折叠区），到两端循环；在插件区和对话区都能用。固定本地按键，不能改绑。',
      sectionQuestion: '提问选项',
      questionPick: '选择第 N 个回答',
      questionHint: 'DSH 提问时按实际选项数 N 动态处理：焦点在输入框里时数字照常输入；焦点不在输入框时 1~N 直接选对应选项（单选自动提交），N+1 聚焦自定义输入框。无选项提问直接打字。',
      unbound: '未绑定',
      noSession: '没有其它会话',
      desktopOnly: '插件区与会话区的 Ctrl/Alt 方向键只有桌面端默认可用；消息历史的 ↑/↓ 是固定的本地输入，Web 也可用。Ctrl+M 在 Web 端默认是 Ctrl+Alt+M。',
    }

    const en = {
      panel: 'Keyboard navigation',
      title: 'Keyboard navigation',
      subtitle: 'Arrow chords move through the plugin area and sessions across all workspaces; Ctrl+J returns to the input, ↑/↓ recall sent messages from an empty composer, and Ctrl+M opens model selection. Editable bindings live in Settings → General → Keyboard shortcuts.',
      sectionPanels: 'Plugin area',
      sectionSessions: 'Session area · expanded workspaces',
      sectionInput: 'Input box',
      sectionMessages: 'Message history',
      sectionModel: 'Model',
      panelPrevious: 'Previous (Conversation included)',
      panelNext: 'Next',
      sessionPrevious: 'Previous session',
      sessionNext: 'Next session',
      focusInput: 'Focus session input',
      messagePrevious: 'Previous sent message',
      messageNext: 'Next sent message',
      modelSelect: 'Open model selector',
      historyHint: 'With an empty composer, ↑ recalls the most recent sent message and another ↑ goes older; ↓ goes newer and clears the draft past the newest item. Only text from currently loaded history is recalled; images and attachments are not restored.',
      modelUnavailable: 'The model selector is unavailable right now',
      sectionGlobal: 'Global',
      globalToggle: 'Show/hide the DSH window',
      globalNote: 'A Windows-wide hotkey registered by the Host, so it also works while the window is unfocused. This is the plugin default; changing config.hotkey in cordis.patch.yml does not update this page.',
      sessionFirst: 'First session',
      sessionLast: 'Last session',
      firstLastNote: 'Session jumps use Alt+Home / Alt+End and skip collapsed workspaces. The shortcut catalog cannot express Home/End, so these are fixed local keys and cannot be rebound.',
      modelAll: 'Applied to all sessions in every workspace',
      modelPartial: 'Model changed here; some other sessions were not updated',
      modelHint: 'After you pick with Ctrl+M, the same selection is written to every other unarchived session across all workspaces (including blank New Session slots); subagents are untouched.',
      sectionSearch: 'Conversation search',
      conversationSearch: 'Search this conversation',
      searchHint: 'Ctrl+F opens a find bar under the composer in this conversation: type a phrase, press Enter to jump to the first match, Enter again for the next, Shift+Enter for the previous, Esc closes. Only currently rendered content is searched; scroll older history into view first.',
      findPlaceholder: 'Search this conversation…',
      findNotFound: 'No results',
      findPrevious: 'Previous match',
      findNext: 'Next match',
      findClose: 'Close find bar',
      sessionMessagePrevious: 'Previous green-dot conversation (unread)',
      sessionMessageNext: 'Next green-dot conversation (unread)',
      messageSessionHint: 'Shift+Up/Down step through conversations with a green unread dot in expanded workspaces (never jumping into collapsed ones), wrapping at both ends, from either the panel or the conversation area. Fixed local keys; cannot be rebound.',
      sectionQuestion: 'Question options',
      questionPick: 'Pick answer N',
      questionHint: 'Adapts to each question\'s option count N: digits type normally while an input has focus; otherwise 1-N pick the matching option (single-select submits automatically) and N+1 focuses the custom answer field. Optionless questions type directly.',
      unbound: 'No shortcut',
      noSession: 'This workspace has no other Session',
      desktopOnly: 'The plugin/session Ctrl/Alt arrow chords have Desktop defaults only. Message-history ↑/↓ is fixed local input and also works on Web. Ctrl+M defaults to Ctrl+Alt+M on Web.',
    }

    const ja = {
      panel: 'キーボード操作',
      title: 'キーボード操作',
      subtitle: '方向キーでプラグイン領域と全ワークスペースのセッションを移動し、Ctrl+J で入力欄へ戻ります。空の入力欄では ↑/↓ で送信履歴を呼び出し、Ctrl+M でモデルを選択します。変更可能なキーは「設定 → 一般 → キーボード ショートカット」で調整できます。',
      sectionPanels: 'プラグイン領域',
      sectionSessions: 'セッション領域・展開中のワークスペース',
      sectionInput: '入力欄',
      sectionMessages: 'メッセージ履歴',
      sectionModel: 'モデル',
      panelPrevious: '前へ（会話を含む）',
      panelNext: '次へ',
      sessionPrevious: '前のセッション',
      sessionNext: '次のセッション',
      focusInput: 'セッションの入力欄にフォーカス',
      messagePrevious: '前の送信メッセージ',
      messageNext: '次の送信メッセージ',
      modelSelect: 'モデル選択を開く',
      historyHint: '空の入力欄で ↑ を押すと最新の送信メッセージを呼び出し、もう一度押すと古い方へ進みます。↓ で新しい方へ進み、最新を過ぎると空に戻ります。読み込まれている履歴の文字だけを呼び出し、画像や添付は復元しません。',
      modelUnavailable: 'モデル選択は現在利用できません',
      sectionGlobal: 'グローバル',
      globalToggle: 'DSH ウィンドウの表示/非表示',
      globalNote: 'Host が登録する Windows 全体のホットキーで、ウィンドウが非アクティブでも動作します。これはプラグインの既定値です。cordis.patch.yml の config.hotkey を変えても本ページには反映されません。',
      sessionFirst: '最初のセッション',
      sessionLast: '最後のセッション',
      firstLastNote: 'セッション移動は Alt+Home / Alt+End。ショートカット目録は Home/End を扱えないため、固定のローカルキーで変更できません。',
      modelAll: '全ワークスペースのセッションに適用しました',
      modelPartial: '現在のセッションは切り替わりましたが、一部のセッションは切り替わりませんでした',
      modelHint: 'Ctrl+M で選ぶと、同じ選択が全ワークスペースの他の未アーカイブ セッション（空白の新規セッションを含む）に書き込まれます。サブエージェントは影響を受けません。',
      sectionSearch: '会話検索',
      conversationSearch: 'この会話を検索',
      searchHint: 'Ctrl+F で現在の会話の下に検索バーを開きます。語句を入力して Enter で最初の一致へ移動し、もう一度 Enter で次へ、Shift+Enter で前へ、Esc で閉じます。現在描画中の内容のみ検索します。未描画の履歴は先にスクロールして表示してください。',
      findPlaceholder: 'この会話を検索…',
      findNotFound: '結果なし',
      findPrevious: '前の一致',
      findNext: '次の一致',
      findClose: '検索バーを閉じる',
      sessionMessagePrevious: '緑ドットの前の会話（未読）',
      sessionMessageNext: '緑ドットの次の会話（未読）',
      messageSessionHint: 'Shift+↑/↓ は展開中のワークスペースにある緑の未読ドット付き会話だけを移動し（折りたたみ済みには移動しません）、両端でループします。固定のローカルキーです。',
      sectionQuestion: '質問の選択肢',
      questionPick: '第 N 番の回答を選ぶ',
      questionHint: '各質問の選択肢数 N に応じて動作します：入力欄にフォーカスがある間は数字は通常入力、それ以外では 1〜N が選択肢を選び（単一選択は自動送信）、N+1 で自由回答欄にフォーカスします。',
      unbound: '未割り当て',
      noSession: 'このワークスペースに他のセッションはありません',
      desktopOnly: 'プラグイン／セッションの Ctrl/Alt 方向キーはデスクトップ版のみ既定です。メッセージ履歴の ↑/↓ は固定のローカル入力で Web でも動作します。Ctrl+M は Web では既定で Ctrl+Alt+M です。',
    }

    const es = {
      panel: 'Navegación con teclado',
      title: 'Navegación con teclado',
      subtitle: 'Las flechas recorren el área de plugins y las sesiones de todos los espacios; Ctrl+J vuelve a la entrada, ↑/↓ recuperan mensajes enviados desde un cuadro vacío y Ctrl+M abre la selección de modelo. Los atajos editables están en Ajustes → General → Atajos de teclado.',
      sectionPanels: 'Área de plugins',
      sectionSessions: 'Área de sesiones · espacios expandidos',
      sectionInput: 'Cuadro de entrada',
      sectionMessages: 'Historial de mensajes',
      sectionModel: 'Modelo',
      panelPrevious: 'Anterior (incluye la conversación)',
      panelNext: 'Siguiente',
      sessionPrevious: 'Sesión anterior',
      sessionNext: 'Sesión siguiente',
      focusInput: 'Enfocar la entrada de la sesión',
      messagePrevious: 'Mensaje enviado anterior',
      messageNext: 'Mensaje enviado siguiente',
      modelSelect: 'Abrir el selector de modelo',
      historyHint: 'Con el cuadro vacío, ↑ recupera el mensaje enviado más reciente y otra ↑ retrocede; ↓ avanza y borra el borrador después del más reciente. Solo se recupera texto del historial cargado; no se restauran imágenes ni adjuntos.',
      modelUnavailable: 'El selector de modelo no está disponible ahora',
      sectionGlobal: 'Global',
      globalToggle: 'Mostrar u ocultar la ventana de DSH',
      globalNote: 'Atajo global de Windows registrado por el Host, así que funciona aunque la ventana no tenga el foco. Es el valor por defecto; cambiar config.hotkey en cordis.patch.yml no actualiza esta página.',
      sessionFirst: 'Primera sesión',
      sessionLast: 'Última sesión',
      firstLastNote: 'Los saltos de sesión usan Alt+Home / Alt+End. El catálogo de atajos no admite Home/End, así que son teclas locales fijas y no se pueden reasignar.',
      modelAll: 'Aplicado a todas las sesiones de todos los espacios',
      modelPartial: 'El modelo cambió en esta sesión; algunas otras sesiones no se actualizaron',
      modelHint: 'Al elegir con Ctrl+M, la misma selección se escribe en las demás sesiones sin archivar de todos los espacios (incluidas las sesiones nuevas en blanco); los subagentes no se afectan.',
      sectionSearch: 'Búsqueda en la conversación',
      conversationSearch: 'Buscar en esta conversación',
      searchHint: 'Ctrl+F abre una barra de búsqueda bajo el compositor en esta conversación: escribe una frase, pulsa Enter para saltar a la primera coincidencia, Enter de nuevo para la siguiente, Shift+Enter para la anterior, Esc cierra. Solo se busca el contenido actualmente renderizado; desplaza primero el historial antiguo a la vista.',
      findPlaceholder: 'Buscar en esta conversación…',
      findNotFound: 'Sin resultados',
      findPrevious: 'Anterior',
      findNext: 'Siguiente',
      findClose: 'Cerrar búsqueda',
      sessionMessagePrevious: 'Anterior conversación con punto verde (no leída)',
      sessionMessageNext: 'Siguiente conversación con punto verde (no leída)',
      messageSessionHint: 'Shift+↑/↓ recorre las conversaciones con punto verde de no leído en los espacios expandidos (nunca entra en los plegados), volviendo a empezar en los extremos. Teclas locales fijas.',
      sectionQuestion: 'Opciones de pregunta',
      questionPick: 'Elegir respuesta N',
      questionHint: 'Se adapta al número N de opciones: los dígitos se escriben normalmente cuando un campo tiene el foco; si no, 1-N elige la opción (única se envía sola) y N+1 enfoca el campo libre.',
      unbound: 'Sin atajo',
      noSession: 'Este espacio de trabajo no tiene otra sesión',
      desktopOnly: 'Las flechas Ctrl/Alt de plugins y sesiones solo tienen valor por defecto en Desktop. Las ↑/↓ del historial son entrada local fija y también funcionan en Web. Ctrl+M usa Ctrl+Alt+M por defecto en Web.',
    }

    const fr = {
      panel: 'Navigation clavier',
      title: 'Navigation clavier',
      subtitle: 'Les flèches parcourent la zone des extensions et les sessions de tous les espaces ; Ctrl+J revient à la saisie, ↑/↓ rappellent les messages envoyés depuis un champ vide et Ctrl+M ouvre le choix du modèle. Les raccourcis modifiables sont dans Réglages → Général → Raccourcis clavier.',
      sectionPanels: 'Zone des extensions',
      sectionSessions: 'Zone des sessions · espaces dépliés',
      sectionInput: 'Champ de saisie',
      sectionMessages: 'Historique des messages',
      sectionModel: 'Modèle',
      panelPrevious: 'Précédent (conversation incluse)',
      panelNext: 'Suivant',
      sessionPrevious: 'Session précédente',
      sessionNext: 'Session suivante',
      focusInput: 'Cibler la saisie de la session',
      messagePrevious: 'Message envoyé précédent',
      messageNext: 'Message envoyé suivant',
      modelSelect: 'Ouvrir le sélecteur de modèle',
      historyHint: 'Avec un champ vide, ↑ rappelle le dernier message envoyé et un autre ↑ remonte ; ↓ avance et efface le brouillard après le plus récent. Seul le texte de l’historique chargé est rappelé ; les images et pièces jointes ne sont pas restaurées.',
      modelUnavailable: 'Le sélecteur de modèle est indisponible pour le moment',
      sectionGlobal: 'Global',
      globalToggle: 'Afficher/masquer la fenêtre DSH',
      globalNote: 'Raccourci Windows global enregistré par le Host, il fonctionne donc même sans focus. C’est la valeur par défaut ; modifier config.hotkey dans cordis.patch.yml ne met pas cette page à jour.',
      sessionFirst: 'Première session',
      sessionLast: 'Dernière session',
      firstLastNote: 'Les sauts de session utilisent Alt+Home / Alt+End. Le catalogue de raccourcis ne gère pas Home/End : ce sont des touches locales fixes, non réassignables.',
      modelAll: 'Appliqué à toutes les sessions de tous les espaces',
      modelPartial: 'Le modèle a changé ici ; certaines autres sessions n’ont pas été mises à jour',
      modelHint: 'Après un choix avec Ctrl+M, la même sélection est écrite dans toutes les autres sessions non archivées de tous les espaces (y compris les sessions vierges) ; les sous-agents ne sont pas concernés.',
      sectionSearch: 'Recherche dans la conversation',
      conversationSearch: 'Rechercher dans cette conversation',
      searchHint: 'Ctrl+F ouvre une barre de recherche sous le compositeur dans cette conversation : saisissez une phrase, Entrée pour aller à la première correspondance, Entrée encore pour la suivante, Maj+Entrée pour la précédente, Échap pour fermer. Seul le contenu actuellement affiché est recherché ; faites d’abord défiler l’historique ancien jusqu’à l’afficher.',
      findPlaceholder: 'Rechercher dans cette conversation…',
      findNotFound: 'Aucun résultat',
      findPrevious: 'Précédent',
      findNext: 'Suivant',
      findClose: 'Fermer la recherche',
      sessionMessagePrevious: 'Conversation précédente avec point vert (non lue)',
      sessionMessageNext: 'Conversation suivante avec point vert (non lue)',
      messageSessionHint: 'Maj+↑/↓ parcourt les conversations portant un point vert non lu dans les espaces dépliés (sans jamais ouvrir un espace replié), en bouclant aux extrémités. Touches locales fixes.',
      sectionQuestion: 'Options de question',
      questionPick: 'Choisir la réponse N',
      questionHint: 'S\'adapte au nombre N d\'options : les chiffres s\'écrivent normalement quand un champ a le focus ; sinon 1-N choisit l\'option (choix unique envoyé automatiquement) et N+1 ouvre le champ libre.',
      unbound: 'Aucun raccourci',
      noSession: 'Cet espace de travail n’a pas d’autre session',
      desktopOnly: 'Les flèches Ctrl/Alt des extensions et sessions n’ont de valeur par défaut que sur Desktop. Les ↑/↓ de l’historique sont une saisie locale fixe et fonctionnent aussi sur le Web. Ctrl+M devient Ctrl+Alt+M sur le Web.',
    }

    const de = {
      panel: 'Tastaturnavigation',
      title: 'Tastaturnavigation',
      subtitle: 'Pfeiltasten bewegen durch den Plugin-Bereich und die Sitzungen aller Arbeitsbereiche; Ctrl+J kehrt zur Eingabe zurück, ↑/↓ rufen gesendete Nachrichten aus einem leeren Feld auf und Ctrl+M öffnet die Modellauswahl. Änderbare Kürzel stehen unter Einstellungen → Allgemein → Tastenkürzel.',
      sectionPanels: 'Plugin-Bereich',
      sectionSessions: 'Sitzungsbereich · aufgeklappte Arbeitsbereiche',
      sectionInput: 'Eingabefeld',
      sectionMessages: 'Nachrichtenverlauf',
      sectionModel: 'Modell',
      panelPrevious: 'Vorheriges (inkl. Unterhaltung)',
      panelNext: 'Nächstes',
      sessionPrevious: 'Vorherige Sitzung',
      sessionNext: 'Nächste Sitzung',
      focusInput: 'Sitzungseingabe fokussieren',
      messagePrevious: 'Vorherige gesendete Nachricht',
      messageNext: 'Nächste gesendete Nachricht',
      modelSelect: 'Modellauswahl öffnen',
      historyHint: 'Bei leerem Eingabefeld ruft ↑ die letzte gesendete Nachricht auf und weiteres ↑ geht zurück; ↓ geht vorwärts und leert den Entwurf nach der neuesten Nachricht. Nur Text aus dem geladenen Verlauf wird zurückgerufen; Bilder und Anhänge werden nicht wiederhergestellt.',
      modelUnavailable: 'Die Modellauswahl ist derzeit nicht verfügbar',
      sectionGlobal: 'Global',
      globalToggle: 'DSH-Fenster ein-/ausblenden',
      globalNote: 'Windows-weites Kürzel, das der Host registriert; es wirkt auch ohne Fensterfokus. Dies ist der Standardwert; eine Änderung von config.hotkey in cordis.patch.yml aktualisiert diese Seite nicht.',
      sessionFirst: 'Erste Sitzung',
      sessionLast: 'Letzte Sitzung',
      firstLastNote: 'Sitzungssprünge nutzen Alt+Home / Alt+End. Der Kürzelkatalog kennt Home/End nicht, daher sind dies feste lokale Tasten ohne Neubelegung.',
      modelAll: 'Für alle Sitzungen in allen Arbeitsbereichen übernommen',
      modelPartial: 'Modell hier gewechselt; einige andere Sitzungen wurden nicht aktualisiert',
      modelHint: 'Nach der Auswahl mit Ctrl+M wird dieselbe Auswahl in alle anderen nicht archivierten Sitzungen aller Arbeitsbereiche geschrieben (einschließlich leerer neuer Sitzungen); Subagenten bleiben unberührt.',
      sectionSearch: 'Suche in der Unterhaltung',
      conversationSearch: 'Diese Unterhaltung durchsuchen',
      searchHint: 'Ctrl+F öffnet eine Suchleiste unter dem Composer in dieser Unterhaltung: Phrase eingeben und Enter drücken, um zum ersten Treffer zu springen, erneut Enter für den nächsten, Umschalt+Enter für den vorherigen, Esc schließt. Gesucht wird nur im aktuell gerenderten Inhalt; älteren Verlauf zuerst sichtbar scrollen.',
      findPlaceholder: 'Diese Unterhaltung durchsuchen…',
      findNotFound: 'Keine Treffer',
      findPrevious: 'Vorheriger Treffer',
      findNext: 'Nächster Treffer',
      findClose: 'Suchleiste schließen',
      sessionMessagePrevious: 'Vorherige Unterhaltung mit grünem Punkt (ungelesen)',
      sessionMessageNext: 'Nächste Unterhaltung mit grünem Punkt (ungelesen)',
      messageSessionHint: 'Umschalt+↑/↓ wechselt durch Unterhaltungen mit grünem Ungelesen-Punkt in aufgeklappten Arbeitsbereichen (nie in eingeklappte) und beginnt an den Enden von vorn. Feste lokale Tasten.',
      sectionQuestion: 'Fragenoptionen',
      questionPick: 'Antwort N wählen',
      questionHint: 'Passt sich an die Optionsanzahl N an: Bei Fokus in einem Eingabefeld werden Ziffern normal eingegeben, sonst wählen 1-N die Option (Einzelauswahl wird gesendet) und N+1 fokussiert das Freitextfeld.',
      unbound: 'Kein Kürzel',
      noSession: 'Dieser Arbeitsbereich hat keine weitere Sitzung',
      desktopOnly: 'Die Ctrl/Alt-Pfeiltasten für Plugins und Sitzungen haben nur auf Desktop Standardwerte. Die ↑/↓ des Nachrichtenverlaufs sind feste lokale Eingaben und funktionieren auch im Web. Ctrl+M ist im Web standardmäßig Ctrl+Alt+M.',
    }

    const ru = {
      panel: 'Навигация с клавиатуры',
      title: 'Навигация с клавиатуры',
      subtitle: 'Сочетания со стрелками перемещают по области плагинов и сессиям всех рабочих пространств; Ctrl+J возвращает курсор в поле ввода, ↑/↓ вызывают отправленные сообщения из пустого поля, а Ctrl+M открывает выбор модели. Изменяемые сочетания находятся в «Настройки → Общие → Сочетания клавиш».',
      sectionPanels: 'Область плагинов',
      sectionSessions: 'Область сессий · раскрытые пространства',
      sectionInput: 'Поле ввода',
      sectionMessages: 'История сообщений',
      sectionModel: 'Модель',
      panelPrevious: 'Предыдущий (включая диалог)',
      panelNext: 'Следующий',
      sessionPrevious: 'Предыдущая сессия',
      sessionNext: 'Следующая сессия',
      focusInput: 'Фокус на ввод сессии',
      messagePrevious: 'Предыдущее отправленное сообщение',
      messageNext: 'Следующее отправленное сообщение',
      modelSelect: 'Открыть выбор модели',
      historyHint: 'В пустом поле ↑ возвращает последнее отправленное сообщение, следующее ↑ идёт назад; ↓ идёт вперёд и очищает черновик после самого нового. Возвращается только текст из загруженной истории; изображения и вложения не восстанавливаются.',
      modelUnavailable: 'Выбор модели сейчас недоступен',
      sectionGlobal: 'Глобально',
      globalToggle: 'Показать/скрыть окно DSH',
      globalNote: 'Глобальное сочетание Windows, зарегистрированное Host, поэтому работает и без фокуса на окне. Это значение по умолчанию; изменение config.hotkey в cordis.patch.yml не обновляет эту страницу.',
      sessionFirst: 'Первая сессия',
      sessionLast: 'Последняя сессия',
      firstLastNote: 'Переходы по сессиям используют Alt+Home / Alt+End. Каталог сочетаний не поддерживает Home/End, поэтому это фиксированные локальные клавиши без переназначения.',
      modelAll: 'Применено ко всем сессиям всех пространств',
      modelPartial: 'Модель изменена здесь; некоторые другие сессии не обновились',
      modelHint: 'После выбора Ctrl+M тот же выбор записывается во все другие неархивные сессии всех пространств (включая пустые новые); субагенты не затрагиваются.',
      sectionSearch: 'Поиск по диалогу',
      conversationSearch: 'Найти в этом диалоге',
      searchHint: 'Ctrl+F открывает панель поиска под полем ввода в этом диалоге: введите фразу и нажмите Enter, чтобы перейти к первому совпадению, Enter ещё раз — к следующему, Shift+Enter — к предыдущему, Esc закрывает. Поиск идёт только по отображаемому содержимому; старую историю нужно сначала прокрутить в видимую область.',
      findPlaceholder: 'Найти в этом диалоге…',
      findNotFound: 'Нет совпадений',
      findPrevious: 'Предыдущее совпадение',
      findNext: 'Следующее совпадение',
      findClose: 'Закрыть поиск',
      sessionMessagePrevious: 'Предыдущий диалог с зелёной точкой (непрочитанный)',
      sessionMessageNext: 'Следующий диалог с зелёной точкой (непрочитанный)',
      messageSessionHint: 'Shift+↑/↓ переходит по диалогам с зелёной точкой непрочитанного только в раскрытых пространствах (не заходит в свёрнутые), зацикливаясь на концах. Фиксированные локальные клавиши.',
      sectionQuestion: 'Варианты ответа',
      questionPick: 'Выбрать ответ N',
      questionHint: 'Подстраивается под число вариантов N: при фокусе в поле ввода цифры вводятся обычно, иначе 1-N выбирают вариант (одиночный отправляется сразу), а N+1 фокусирует поле свободного ответа.',
      unbound: 'Без сочетания',
      noSession: 'В этом рабочем пространстве нет другой сессии',
      desktopOnly: 'Ctrl/Alt-стрелки плагинов и сессий имеют значения по умолчанию только в Desktop. Стрелки ↑/↓ истории — фиксированный локальный ввод и работают в Web. Ctrl+M в Web по умолчанию становится Ctrl+Alt+M.',
    }

    const pt = {
      panel: 'Navegação por teclado',
      title: 'Navegação por teclado',
      subtitle: 'As setas percorrem a área de plugins e as sessões de todos os espaços; Ctrl+J volta à entrada, ↑/↓ recuperam mensagens enviadas de uma caixa vazia e Ctrl+M abre a seleção de modelo. Os atalhos editáveis ficam em Configurações → Geral → Atalhos de teclado.',
      sectionPanels: 'Área de plugins',
      sectionSessions: 'Área de sessões · espaços expandidos',
      sectionInput: 'Caixa de entrada',
      sectionMessages: 'Histórico de mensagens',
      sectionModel: 'Modelo',
      panelPrevious: 'Anterior (inclui a conversa)',
      panelNext: 'Próximo',
      sessionPrevious: 'Sessão anterior',
      sessionNext: 'Sessão seguinte',
      focusInput: 'Focar a entrada da sessão',
      messagePrevious: 'Mensagem enviada anterior',
      messageNext: 'Mensagem enviada seguinte',
      modelSelect: 'Abrir o seletor de modelo',
      historyHint: 'Com a caixa vazia, ↑ recupera a mensagem enviada mais recente e outro ↑ recua; ↓ avança e limpa o rascunho depois da mais recente. Só é recuperado texto do histórico carregado; imagens e anexos não são restaurados.',
      modelUnavailable: 'O seletor de modelo está indisponível agora',
      sectionGlobal: 'Global',
      globalToggle: 'Mostrar/ocultar a janela do DSH',
      globalNote: 'Atalho global do Windows registado pelo Host, por isso funciona mesmo sem foco. Este é o valor predefinido; alterar config.hotkey em cordis.patch.yml não atualiza esta página.',
      sessionFirst: 'Primeira sessão',
      sessionLast: 'Última sessão',
      firstLastNote: 'Os saltos de sessão usam Alt+Home / Alt+End. O catálogo de atalhos não suporta Home/End, por isso são teclas locais fixas e não podem ser reatribuídas.',
      modelAll: 'Aplicado a todas as sessões de todos os espaços',
      modelPartial: 'O modelo mudou aqui; algumas sessões não foram atualizadas',
      modelHint: 'Depois de escolher com Ctrl+M, a mesma seleção é gravada em todas as outras sessões não arquivadas de todos os espaços (incluindo as novas sessões vazias); subagentes não são afetados.',
      sectionSearch: 'Pesquisa na conversa',
      conversationSearch: 'Pesquisar nesta conversa',
      searchHint: 'Ctrl+F abre uma barra de pesquisa sob o compositor nesta conversa: digite uma frase, pressione Enter para saltar para o primeiro resultado, Enter de novo para o próximo, Shift+Enter para o anterior, Esc fecha. Só o conteúdo atualmente renderizado é pesquisado; role o histórico antigo até ficar visível primeiro.',
      findPlaceholder: 'Pesquisar nesta conversa…',
      findNotFound: 'Sem resultados',
      findPrevious: 'Anterior',
      findNext: 'Próximo',
      findClose: 'Fechar pesquisa',
      sessionMessagePrevious: 'Conversa anterior com ponto verde (não lida)',
      sessionMessageNext: 'Próxima conversa com ponto verde (não lida)',
      messageSessionHint: 'Shift+↑/↓ navega por conversas com ponto verde de não lida apenas em espaços expandidos (nunca entra em recolhidos), voltando ao início nas extremidades. Teclas locais fixas.',
      sectionQuestion: 'Opções da pergunta',
      questionPick: 'Escolher resposta N',
      questionHint: 'Adapta-se ao número N de opções: com foco em um campo, os dígitos são digitados normalmente; caso contrário, 1-N escolhe a opção (única envia automaticamente) e N+1 foca o campo livre.',
      unbound: 'Sem atalho',
      noSession: 'Este espaço de trabalho não tem outra sessão',
      desktopOnly: 'As setas Ctrl/Alt de plugins e sessões só têm valor predefinido no Desktop. As ↑/↓ do histórico são entrada local fixa e também funcionam na Web. Ctrl+M passa a Ctrl+Alt+M por predefinição na Web.',
    }

    /**
     * Read one slot's entries, tolerating both accessor names.
     * @param ctx - the browser context the plugin runs on.
     * @param name - slot name.
     * @returns the registered entries, or an empty list.
     */
    function slotEntries(ctx, name) {
      try {
        const list = ctx.slots.entriesOfSlot(name)
        if (Array.isArray(list)) return list
      } catch (error) {
        console.error(`[keynav] cannot read slot ${name}:`, error)
      }
      try {
        return ctx.slots.entries(name)
      } catch (error) {
        return []
      }
    }

    /**
     * Plugin area in sidebar order, starting with the Conversation (null).
     * @param ctx - the browser context the plugin runs on.
     * @returns the selectable panel ids, Conversation first.
     */
    function panelOrder(ctx) {
      const mains = new Set()
      for (const entry of slotEntries(ctx, 'main')) {
        const options = entry === undefined || entry === null ? undefined : entry.options
        if (options === undefined || options === null) continue
        if (options.key !== undefined) mains.add(options.key)
      }
      const rows = []
      let index = 0
      for (const entry of slotEntries(ctx, 'sidebar.panellist')) {
        const options = entry === undefined || entry === null ? undefined : entry.options
        if (options === undefined || options === null) continue
        // A row without a page behind it cannot be selected.
        if (options.id === undefined || !mains.has(options.id)) continue
        rows.push({ id: options.id, order: typeof options.order === 'number' ? options.order : 0, index })
        index += 1
      }
      rows.sort((left, right) => left.order - right.order || left.index - right.index)
      return [null, ...rows.map(row => row.id)]
    }

    /**
     * Resolve the next panel selection without changing anything.
     * @param ctx - the browser context the plugin runs on.
     * @param delta - +1 for down, -1 for up.
     * @returns the layout service and the target id, or undefined when unavailable.
     */
    function planPanel(ctx, delta) {
      const layout = ctx.get('layout')
      if (layout === undefined) return undefined
      const order = panelOrder(ctx)
      if (order.length === 0) return undefined
      const current = layout.panelInfo.getSnapshot().activePanelId
      const at = order.indexOf(current === undefined ? null : current)
      return { layout, id: order[(at < 0 ? 0 : at + delta + order.length) % order.length] }
    }

    /**
     * Apply a panel plan.
     * @param plan - resolved layout and target id.
     */
    function applyPanel(plan) {
      try {
        plan.layout.selectPanel(plan.id)
      } catch (error) {
        console.error('[keynav] selecting the panel failed:', error)
      }
    }

    /**
     * The Session the main column presents.
     * @param ctx - the browser context the plugin runs on.
     * @returns its id and listed row, if any.
     */
    function currentSession(ctx) {
      const sessions = ctx.get('sessions')
      if (sessions === undefined) return undefined
      const snapshot = sessions.list.getSnapshot()
      if (snapshot === undefined || snapshot === null) return undefined
      const byId = snapshot.byId === undefined || snapshot.byId === null ? {} : snapshot.byId
      const presented = (id) => {
        const row = byId[id]
        if (row === undefined || row === null) return undefined
        const count = row.retainedBy === undefined || row.retainedBy === null ? 0 : row.retainedBy.mainView
        return typeof count === 'number' && count > 0 ? row : undefined
      }
      // Host-list members first: those are the rows the session area shows.
      for (const id of snapshot.ids === undefined ? [] : snapshot.ids) {
        const row = presented(id)
        if (row !== undefined) return { id, row }
      }
      // Retained subagent fallback rows stay outside the list but can be shown.
      for (const id of Object.keys(byId)) {
        const row = presented(id)
        if (row !== undefined) return { id, row }
      }
      return undefined
    }

    /**
     * The sessions of one workspace, in the sidebar's default ("updated") row
     * order: the selected blank first, then pinned rows, then the rest newest
     * first — the same partitions `sectionMembers` applies. Archived rows stay
     * hidden, like the default archived filter, and subagent children never
     * appear as rows.
     *
     * The workspace is the one that owns `anchorId`. Without a presented Session
     * — archiving the open conversation leaves the blank New Session page behind
     * — the most recent listed Session names the workspace instead, so stepping
     * still starts inside the workspace the user was working in.
     * @param ctx - the browser context the plugin runs on.
     * @param anchorId - the presented Session, or undefined when none is shown.
     * @returns ordered member ids, or undefined without a session list.
     */
    function workspaceSequence(ctx, anchorId) {
      const sessions = ctx.get('sessions')
      if (sessions === undefined) return undefined
      const snapshot = sessions.list.getSnapshot()
      if (snapshot === undefined || snapshot === null) return undefined
      const byId = snapshot.byId === undefined || snapshot.byId === null ? {} : snapshot.byId
      const listed = snapshot.ids === undefined ? [] : snapshot.ids

      const workspaces = ctx.get('workspaces')
      const listedWorkspaces = workspaces === undefined ? undefined : workspaces.list.getSnapshot()
      const items = listedWorkspaces === undefined || listedWorkspaces === null || listedWorkspaces.items === undefined
        ? []
        : listedWorkspaces.items
      const archived = new Set(listedWorkspaces === undefined || listedWorkspaces === null || listedWorkspaces.archivedSessionIds === undefined
        ? []
        : listedWorkspaces.archivedSessionIds)
      const pinned = new Set(listedWorkspaces === undefined || listedWorkspaces === null || listedWorkspaces.pinnedSessionIds === undefined
        ? []
        : listedWorkspaces.pinnedSessionIds)

      // One pass: which workspace accounts for which Session.
      const ownerOf = new Map()
      for (const workspace of items) {
        for (const id of workspace.sessionIds) {
          if (!ownerOf.has(id)) ownerOf.set(id, workspace)
        }
      }

      let members
      const anchor = anchorId === undefined ? listed.find(id => ownerOf.has(id)) : anchorId
      const owner = anchor === undefined ? undefined : ownerOf.get(anchor)
      if (owner !== undefined) {
        members = owner.sessionIds
      } else if (items.length > 0) {
        // Ungrouped bucket: listed Sessions no workspace accounts for.
        members = listed.filter(id => !ownerOf.has(id))
      } else {
        // No workspace registry: keep the flat list so the command still works.
        members = listed
      }

      const visible = members.filter((id) => {
        const row = byId[id]
        if (row === undefined || row === null) return false
        if (row.origin === 'subagent') return false
        if (row.blank === true && id !== anchorId) return false
        return !archived.has(id)
      })
      const recency = (id) => {
        const value = byId[id].updatedAt
        return typeof value === 'number' ? value : 0
      }
      const newestFirst = visible.slice().sort((left, right) => recency(right) - recency(left))
      const blanks = newestFirst.filter(id => byId[id].blank === true)
      const leading = newestFirst.filter(id => byId[id].blank !== true && pinned.has(id))
      const rest = newestFirst.filter(id => byId[id].blank !== true && !pinned.has(id))
      return [...blanks, ...leading, ...rest]
    }

    /**
     * Keys of the workspace groups currently expanded in the sidebar, read
     * from [data-row-key="workspace:<id>"][aria-expanded="true"]. Returns
     * undefined when no group rows are rendered (so nothing is filtered).
     * @returns expanded workspace keys, or undefined.
     */
    function expandedWorkspaceKeys() {
      if (typeof document === 'undefined') return undefined
      const rows = [...document.querySelectorAll('[data-row-key^="workspace:"]')]
      if (rows.length === 0) return undefined
      const expanded = new Set()
      for (const row of rows) {
        if (row.getAttribute('aria-expanded') !== 'true') continue
        const key = row.getAttribute('data-row-key')
        if (key !== null) expanded.add(key.slice('workspace:'.length))
      }
      return expanded
    }

    /**
     * All visible Sessions across every expanded Workspace, in the sidebar's
     * group order (each Workspace's pinned-first, newest-first rows, then any
     * ungrouped rows). Collapsed Workspaces are skipped, matching what the
     * user sees; archived rows and subagent children stay hidden.
     * @param ctx - the browser context the plugin runs on.
     * @param anchorId - the presented Session, or undefined when none is shown.
     * @returns ordered Session ids across expanded workspaces.
     */
    function sidebarSequence(ctx, anchorId) {
      const sessions = ctx.get('sessions')
      if (sessions === undefined) return undefined
      const snapshot = sessions.list.getSnapshot()
      if (snapshot === undefined || snapshot === null) return undefined
      const byId = snapshot.byId === undefined || snapshot.byId === null ? {} : snapshot.byId
      const listed = snapshot.ids === undefined ? [] : snapshot.ids

      const workspaces = ctx.get('workspaces')
      const ws = workspaces === undefined || workspaces === null ? undefined : workspaces.list.getSnapshot()
      const items = ws === undefined || ws === null || ws.items === undefined ? [] : ws.items
      const archived = new Set(ws === undefined || ws === null || ws.archivedSessionIds === undefined ? [] : ws.archivedSessionIds)
      const pinned = new Set(ws === undefined || ws === null || ws.pinnedSessionIds === undefined ? [] : ws.pinnedSessionIds)

      const ownerOf = new Set()
      for (const workspace of items) {
        for (const id of workspace.sessionIds === undefined ? [] : workspace.sessionIds) ownerOf.add(id)
      }
      const recency = (id) => {
        const value = byId[id].updatedAt
        return typeof value === 'number' ? value : 0
      }
      const orderMembers = (members) => {
        const visible = members.filter((id) => {
          const row = byId[id]
          if (row === undefined || row === null) return false
          if (row.origin === 'subagent') return false
          if (row.blank === true && id !== anchorId) return false
          return !archived.has(id)
        })
        const newestFirst = visible.slice().sort((left, right) => recency(right) - recency(left))
        const blanks = newestFirst.filter(id => byId[id].blank === true)
        const leading = newestFirst.filter(id => byId[id].blank !== true && pinned.has(id))
        const rest = newestFirst.filter(id => byId[id].blank !== true && !pinned.has(id))
        return [...blanks, ...leading, ...rest]
      }
      const expanded = expandedWorkspaceKeys()
      const result = []
      for (const workspace of items) {
        if (expanded !== undefined && !expanded.has(workspace.workspaceId)) continue
        result.push(...orderMembers(workspace.sessionIds === undefined ? [] : workspace.sessionIds))
      }
      const ungrouped = listed.filter(id => !ownerOf.has(id))
      if (ungrouped.length > 0) result.push(...orderMembers(ungrouped))
      return result
    }

    /**
     * Resolve the next Session across all workspaces in sidebar order, wrapping at both ends.
     * @param ctx - the browser context the plugin runs on.
     * @param delta - +1 for down, -1 for up.
     * @returns the workspace service and the target id, or undefined when unavailable.
     */
    function planSession(ctx, delta) {
      const workspace = ctx.get('uiWorkspace')
      if (workspace === undefined) return undefined
      const current = currentSession(ctx)
      const sequence = sidebarSequence(ctx, current === undefined ? undefined : current.id)
      if (sequence === undefined || sequence.length === 0) return undefined
      // Nothing is presented — for example the open conversation was archived:
      // enter that workspace's list from the side the arrow points at.
      const at = current === undefined ? -1 : sequence.indexOf(current.id)
      const next = at < 0
        ? sequence[delta > 0 ? 0 : sequence.length - 1]
        : sequence[(at + delta + sequence.length) % sequence.length]
      if (next === undefined) return undefined
      if (current !== undefined && next === current.id) return undefined
      return { workspace, id: next }
    }

    /**
     * Green-dot session rows currently rendered in the sidebar: a row carrying
     * the unread completion dot ([data-state="done"]) but not the failed red
     * dot. Used as a fallback when the status table has not caught up.
     * @returns the row elements in DOM order.
     */
    function greenDotRows() {
      if (typeof document === 'undefined') return []
      return [...document.querySelectorAll('[data-row-key^="session:"]')].filter(row =>
        row.querySelector('[data-state="done"]') !== null
        && row.querySelector('[data-state="error"]') === null)
    }

    /**
     * All unread (green-dot) Sessions across every Workspace, in sidebar order.
     * The official host-backed status table covers collapsed Workspaces and
     * overflow rows too; the rendered DOM rows act as a fallback.
     * @param ctx - the browser context the plugin runs on.
     * @returns ordered Session ids with an unread green dot.
     */
    function greenDotSequence(ctx) {
      const sequence = sidebarSequence(ctx, undefined)
      if (sequence === undefined) return []
      const status = ctx.get('uiSession:sessionStatus')
        ?? ctx.get('uiSession')?.sessionStatus
        ?? ctx.uiSession?.sessionStatus
      const snapshot = typeof status?.getSnapshot === 'function' ? status.getSnapshot() : undefined
      const domIds = new Set(greenDotRows().map(row => {
        const key = row.getAttribute('data-row-key')
        return key === null ? undefined : key.slice('session:'.length)
      }))
      return sequence.filter(id => {
        const entry = snapshot === undefined || snapshot === null ? undefined
          : (typeof snapshot.get === 'function' ? snapshot.get(id) : snapshot[id])
        if (entry !== undefined && entry !== null
          && entry.completionUnread === true && entry.completionFailed !== true) return true
        return domIds.has(id)
      })
    }

    /**
     * Jump to the previous/next green-dot Session across all workspaces.
     * @param ctx - the browser context the plugin runs on.
     * @param delta - +1 for down, -1 for up.
     * @returns true when a target was opened.
     */
    function jumpToGreenDotRow(ctx, delta) {
      const workspace = ctx.get('uiWorkspace')
      if (workspace === undefined) return false
      const ids = greenDotSequence(ctx)
      if (ids.length === 0) return false
      const current = currentSession(ctx)
      const at = current === undefined ? -1 : ids.indexOf(current.id)
      const next = at < 0
        ? (delta > 0 ? 0 : ids.length - 1)
        : (at + delta + ids.length) % ids.length
      const id = ids[next]
      if (id === undefined) return false
      if (current !== undefined && id === current.id) return false
      workspace.openSession(id)
      return true
    }

    /**
     * Pick a numbered answer option in a DSH "ask user question" card, or
     * focus the custom answer field with the number right after the options.
     * Number keys work only while a question card is presented and focus is
     * outside text inputs, so typing digits into a custom answer field is
     * never hijacked.
     * @param number - 1-based option index.
     * @returns true when an option button was clicked.
     */
    function pickQuestionOption(number) {
      if (typeof document === 'undefined') return false
      const frame = document.querySelector('[data-question-key]')
      if (frame === null) return false
      const rows = frame.querySelectorAll('[data-option-row]')
      // A question with no numbered options is a pure free-text prompt:
      // digits must go straight into its autofocused textarea.
      if (rows.length === 0) return false
      // The custom free-text row follows the numbered options, so N+1
      // focuses its textarea instead of typing the digit into it.
      const custom = frame.querySelector('textarea')
      if (custom !== null && number === rows.length + 1) {
        custom.focus()
        return true
      }
      const row = rows[number - 1]
      if (row === undefined) return false
      const button = row.querySelector('button[role="radio"], button[role="checkbox"]')
      if (button === null || button.disabled) return false
      button.click()
      // A single-select option only updates the draft; on the last (or only)
      // question the host still waits for the footer submit button. After React
      // commits the selection, click it if the card is still awaiting an answer.
      if (button.getAttribute('role') === 'radio') {
        setTimeout(() => {
          const live = document.querySelector('[data-question-key]')
          if (live === null) return
          const buttons = [...live.querySelectorAll('footer button')]
          const submit = buttons[buttons.length - 1]
          const checked = live.querySelector('button[role="radio"][aria-checked="true"]')
          if (submit !== undefined && !submit.disabled && checked !== undefined) submit.click()
        }, 60)
      }
      return true
    }

    /**
     * Apply a session plan.
     * @param plan - resolved workspace and target id.
     */
    function applySession(plan) {
      try {
        plan.workspace.openSession(plan.id)
      } catch (error) {
        console.error('[keynav] opening the session failed:', error)
      }
    }

    /**
     * Resolve the composer facade of one Session through its scope.
     * @param ctx - the browser context the plugin runs on.
     * @param sessionId - the Session whose composer is wanted.
     * @returns the input facade, or undefined while the Session is not resident.
     */
    function composerInput(ctx, sessionId) {
      const sessions = ctx.get('sessions')
      if (sessions === undefined) return undefined
      const scope = sessions.scope(sessionId)
      if (scope === undefined) return undefined
      const conversation = scope.get('conversation')
      if (conversation === undefined || conversation === null) return undefined
      if (conversation.input === undefined || conversation.input === null) return undefined
      try {
        return conversation.input.for(scope)
      } catch (error) {
        console.error('[keynav] composer facade unavailable:', error)
        return undefined
      }
    }

    /**
     * Read the current Session's sent-message text from the official Chat
     * projection. `order` includes folded/hidden rows; `nodes.get` resolves
     * them without imposing render order, so history is not limited to whatever
     * the viewport currently shows.
     * @param ctx - the browser context the plugin runs on.
     * @param sessionId - Session whose loaded history is wanted.
     * @returns ordered `{ key, seq, text }` entries; non-text content is omitted.
     */
    function sentMessages(ctx, sessionId) {
      const conversation = ctx.get('uiConversation')
      if (conversation === undefined) return []
      let binding
      try {
        binding = conversation.binding(sessionId)
      } catch (error) {
        console.error('[keynav] conversation binding unavailable:', error)
        return []
      }
      let chat = binding.target('chat').getSnapshot()
      if (chat === undefined) {
        binding.activate('chat')
        chat = binding.target('chat').getSnapshot()
      }
      if (chat === undefined || chat.order === undefined || chat.nodes === undefined) return []
      const messages = []
      const durableRpcIds = new Set()
      for (const key of chat.order) {
        const node = chat.nodes.get(key)
        if (node === undefined || node === null || (node.kind !== 'user' && node.kind !== 'steering')) continue
        const data = node.data
        if (data === undefined || data === null) continue
        const source = data.source
        if (source === undefined || source === null || source.kind !== 'user') continue
        const content = data.content
        if (!Array.isArray(content)) continue
        const text = content
          .filter(part => part !== undefined && part !== null && part.type === 'text' && typeof part.text === 'string')
          .map(part => part.text)
          .join('\n\n')
        if (text.trim() === '') continue
        const rpcId = typeof source.rpcId === 'string' ? source.rpcId : undefined
        if (rpcId !== undefined) durableRpcIds.add(rpcId)
        messages.push({ key: rpcId === undefined ? `seq:${data.seq}` : `rpc:${rpcId}`, seq: data.seq, text })
      }
      messages.sort((left, right) => left.seq - right.seq)
      // Accepted local echoes can exist briefly before their durable user/message
      // node. Keep them in history without duplicating the row once it lands.
      const sessions = ctx.get('sessions')
      const session = sessions === undefined ? undefined : sessions.binding(sessionId)?.session
      const pending = session === undefined || session.getSnapshot === undefined
        ? []
        : session.getSnapshot().pendingSubmissions ?? []
      for (const echo of pending) {
        if (echo === undefined || echo === null || typeof echo.text !== 'string' || echo.text.trim() === '') continue
        if (durableRpcIds.has(echo.requestId)) continue
        messages.push({ key: `rpc:${echo.requestId}`, seq: Number.MAX_SAFE_INTEGER, text: echo.text })
      }
      return messages
    }

    /**
     * Resolve one history step without mutating the composer.
     * @param ctx - the browser context the plugin runs on.
     * @param delta - -1 for older, +1 for newer.
     * @param target - the event's original editable element.
     * @param memory - per-Session cursor owned by the plugin.
     * @returns the input and next draft text, or undefined when arrows belong to
     * the editor/menu rather than message history.
     */
    function planMessage(ctx, delta, target, memory) {
      if (target === undefined || target === null || typeof target.closest !== 'function') return undefined
      if (target.closest('[data-input-scroll]') === null) return undefined
      if (target.isContentEditable !== true) return undefined
      const current = currentSession(ctx)
      if (current === undefined) return undefined
      const owner = target.closest('[data-conversation-session]')
      if (owner === null || owner.getAttribute('data-conversation-session') !== current.id) return undefined
      const input = composerInput(ctx, current.id)
      if (input === undefined) return undefined
      const state = input.state.getSnapshot()
      if (state.phase !== 'plain') return undefined
      if (state.attachmentIds !== undefined && state.attachmentIds.length > 0) return undefined
      const cursor = memory.get(current.id)
      if (state.draft !== '' && (cursor === undefined || state.draft !== cursor.text || cursor.draftRev !== state.draftRev)) {
        memory.delete(current.id)
        return undefined
      }
      const messages = sentMessages(ctx, current.id)
      if (messages.length === 0) return undefined
      if (state.draft === '') {
        if (delta > 0) return undefined
        const newest = messages[messages.length - 1]
        memory.set(current.id, { key: newest.key, text: newest.text, draftRev: state.draftRev })
        return { input, sessionId: current.id, key: newest.key, text: newest.text }
      }
      if (cursor === undefined) return undefined
      const at = messages.findIndex(message => message.key === cursor.key)
      if (at < 0) {
        memory.delete(current.id)
        return undefined
      }
      const next = at + delta
      if (next < 0) return { input, sessionId: current.id, key: cursor.key, text: cursor.text }
      if (next >= messages.length) {
        memory.delete(current.id)
        return { input, sessionId: current.id, key: null, text: '' }
      }
      const message = messages[next]
      memory.set(current.id, { key: message.key, text: message.text, draftRev: state.draftRev })
      return { input, sessionId: current.id, key: message.key, text: message.text }
    }

    /**
     * Apply one history plan and refresh its draft revision. Keeping the rev in
     * the cursor means an edit/undo that leaves identical clipboard text still
     * hands the arrows back to the editor.
     * @param plan - resolved input and next draft.
     * @param memory - per-Session cursor owned by the plugin.
     */
    function applyMessage(plan, memory) {
      plan.input.setDraft(plan.text)
      if (plan.key === null) {
        memory.delete(plan.sessionId)
      } else {
        memory.set(plan.sessionId, {
          key: plan.key,
          text: plan.text,
          draftRev: plan.input.state.getSnapshot().draftRev,
        })
      }
      plan.input.focus()
    }

    /**
     * Resolve the current Session and composer for the model command.
     * @param ctx - the browser context the plugin runs on.
     * @returns a model-selector plan, or undefined without a usable Session.
     */
    /**
     * Resolve the first or the last Session across all workspaces.
     * Alt+Home / Alt+End are not expressible as catalog shortcuts (Home and End
     * are not valid physical codes there), so this plugin serves them itself and
     * the panel lists them as fixed keys.
     * @param ctx - the browser context the plugin runs on.
     * @param edge - `first` or `last`.
     * @returns the workspace, the target id, and whether it is already open.
     */
    function planSessionEdge(ctx, edge) {
      const workspace = ctx.get('uiWorkspace')
      if (workspace === undefined) return undefined
      const current = currentSession(ctx)
      const sequence = sidebarSequence(ctx, current === undefined ? undefined : current.id)
      if (sequence === undefined || sequence.length === 0) return undefined
      const id = edge === 'first' ? sequence[0] : sequence[sequence.length - 1]
      if (id === undefined) return undefined
      return { workspace, id, same: current !== undefined && current.id === id }
    }

    /**
     * Sessions that receive a model picked with Ctrl+M: every unarchived,
     * non-subagent Session across all workspaces, including each workspace's
     * blank New Session slot. The picker's own Session is excluded.
     * @param ctx - the browser context the plugin runs on.
     * @param currentId - the Session the picker was opened from.
     * @returns target Session ids, the current Session excluded.
     */
    function modelTargets(ctx, currentId) {
      const sessions = ctx.get('sessions')
      if (sessions === undefined) return []
      const targets = new Set()
      try {
        const snapshot = sessions.list.getSnapshot()
        const byId = snapshot === undefined || snapshot === null || snapshot.byId === undefined || snapshot.byId === null
          ? {}
          : snapshot.byId
        const listed = snapshot === undefined || snapshot === null || snapshot.ids === undefined ? [] : snapshot.ids
        const workspaces = ctx.get('workspaces')
        const ws = workspaces === undefined || workspaces === null ? undefined : workspaces.list.getSnapshot()
        const items = ws === undefined || ws === null || ws.items === undefined ? [] : ws.items
        const archived = new Set(ws === undefined || ws === null || ws.archivedSessionIds === undefined ? [] : ws.archivedSessionIds)
        for (const workspace of items) {
          for (const id of workspace.sessionIds === undefined ? [] : workspace.sessionIds) targets.add(id)
        }
        for (const id of listed) targets.add(id)
        for (const id of [...targets]) {
          const row = byId[id]
          if (row === undefined || row === null || row.origin === 'subagent' || archived.has(id)) targets.delete(id)
        }
      } catch (error) {
        console.error('[keynav] reading sessions for model sync failed:', error)
      }
      targets.delete(currentId)
      return [...targets].filter(id => sessions.subagentAddress(id) === undefined)
    }

    /**
     * Write one picked selection to the other Sessions across all workspaces through
     * the same Host RPC the official selector uses (`session.selectModel`), so
     * every Session stores its own durable selection. A Session that refuses
     * the write (running, held by a writer) is counted and skipped; the current
     * Session has already succeeded by the time this runs.
     * @param ctx - the browser context the plugin runs on.
     * @param selection - provider/model/reasoningEffort picked for the current Session.
     * @param targets - the other Session ids across all workspaces.
     * @returns how many targets could not be updated.
     */
    async function propagateModel(ctx, selection, targets) {
      if (selection === undefined || selection === null || targets.length === 0) return 0
      let remoteSession
      let models
      try {
        remoteSession = ctx.get('remote:session') ?? ctx.get('remote.session') ?? ctx.get('remote')?.session
      } catch (error) {
        console.error('[keynav] model wire face unavailable:', error)
      }
      try {
        models = ctx.get('modelDirectories')
      } catch (error) {
        console.error('[keynav] model directories unavailable:', error)
      }
      const payload = {
        provider: selection.provider,
        model: selection.model,
        ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
      }
      const sessions = ctx.get('sessions')
      // A Session already carrying this exact selection needs no second durable
      // write. Its projection face only exists while it is retained, so anything
      // unreadable falls through to the write below.
      const alreadySelected = (id) => {
        try {
          const projected = sessions?.binding(id)?.session?.projections?.faceOf('modelSelection')?.getSnapshot()
          const existing = projected?.next
          return existing !== undefined && existing !== null
            && existing.provider === payload.provider
            && existing.model === payload.model
            && (payload.reasoningEffort === undefined || existing.reasoningEffort === payload.reasoningEffort)
        } catch {
          return false
        }
      }
      let failed = 0
      // Batched so a large workspace set does not fire every RPC at once.
      for (let at = 0; at < targets.length; at += 8) {
        await Promise.all(targets.slice(at, at + 8).map(async (id) => {
          if (alreadySelected(id)) return
          try {
            if (remoteSession !== undefined && remoteSession !== null && typeof remoteSession.selectModel === 'function') {
              const result = await remoteSession.selectModel({ sessionId: id, ...payload })
              if (result !== undefined && result !== null && result.ok === false) {
                throw result.error ?? new Error('selectModel failed')
              }
            } else if (models !== undefined && models !== null) {
              const result = await models.directoryFor(id).select(payload)
              if (result !== undefined && result !== null && result.ok === false) {
                throw result.error ?? new Error('select failed')
              }
            } else {
              failed += 1
            }
          } catch (error) {
            failed += 1
            console.error('[keynav] applying the selected model to another session failed:', error)
          }
        }))
      }
      return failed
    }

    /**
     * Resolve the conversation search command target.
     * @param ctx - the browser context the plugin runs on.
     * @returns the layout and the Session to search, or undefined.
     */
    function planSearch(ctx) {
      const current = currentSession(ctx)
      if (current !== undefined) return { layout: ctx.get('layout'), sessionId: current.id }
      const layout = ctx.get('layout')
      const active = layout?.panelInfo?.getSnapshot?.().activePanelId
      if (active === PANEL_ID) return { layout, sessionId: findBarState.snapshot.sessionId }
      return undefined
    }

    /**
     * Apply a search plan: remember the target Session, open this panel and
     * focus its search input.
     * @param plan - resolved layout and Session id.
     */
    function applySearch(plan) {
      findUserTookOver = false
      setFindBarOpen(true, plan.sessionId)
      if (plan.layout !== undefined && plan.layout !== null) {
        try {
          plan.layout.selectPanel(null)
        } catch (error) {
          console.error('[keynav] returning to the Conversation failed:', error)
        }
      }
    }


    /** Focus a Session's composer once it mounts (used after leaving search). */
    function focusSearchComposer(ctx, sessionId) {
      if (sessionId === undefined || sessionId === null) return
      let frames = 0
      const wait = () => {
        const input = composerInput(ctx, sessionId)
        if (input !== undefined) {
          ensureFocus(input, 5)
          return
        }
        frames += 1
        if (frames < 60 && typeof requestAnimationFrame === 'function') requestAnimationFrame(wait)
      }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(wait)
    }


    function planModel(ctx) {
      const current = currentSession(ctx)
      if (current === undefined) return undefined
      const input = composerInput(ctx, current.id)
      if (input === undefined) return undefined
      const sessions = ctx.get('sessions')
      const scope = sessions === undefined ? undefined : sessions.scope(current.id)
      if (scope === undefined) return undefined
      if (sessions.subagentAddress(current.id) !== undefined) return undefined
      const targets = modelTargets(ctx, current.id)
      return { input, layout: ctx.get('layout'), scope, sessionId: current.id, targets }
    }

    /**
     * Open DSH's official /model popup through the public trigger controller.
     *
     * The synthetic hit is a collapsed span at the draft end: opening and
     * settling the popup therefore cannot consume or rewrite the user's draft.
     * The command menu is only a short-lived launcher; the visible result is the
     * same model selector the slash command and composer seat use.
     * @param plan - resolved Session/composer/layout.
     * @param ctx - the browser context the plugin runs on.
     * @param t - localized plugin copy.
     * @param cleanups - plugin-owned disposer set for the pending subscription.
     */
    function applyModel(plan, ctx, t, cleanups) {
      let cancelled = false
      const cancel = () => { cancelled = true; cleanups.delete(cancel) }
      cleanups.add(cancel)
      if (plan.layout !== undefined) {
        try {
          plan.layout.selectPanel(null)
        } catch (error) {
          console.error('[keynav] returning to the Conversation failed:', error)
        }
      }
      const open = () => {
        cleanups.delete(cancel)
        if (cancelled) return
        // One focus only: a retry loop could steal focus back after the model
        // popup has already moved it into its own menu.
        try {
          plan.input.focus()
        } catch (error) {
          console.error('[keynav] model focus failed:', error)
        }
        const triggers = ctx.get('inputTriggers')
        if (triggers === undefined) {
          plan.input.notify('error', t('modelUnavailable'))
          return
        }
        let controller
        try {
          controller = triggers.sessionOf(plan.scope)
        } catch (error) {
          console.error('[keynav] model launcher unavailable:', error)
          plan.input.notify('error', t('modelUnavailable'))
          return
        }
        if (controller.menu.getSnapshot().open) controller.dismiss()
        // Watch the current Session’s shared directory: a pick in the popup
        // lands there first (pending, then settled), which is the signal to write
        // the same selection to the workspace’s other Sessions.
        let directory
        try {
          directory = ctx.get('modelDirectories')?.directoryFor(plan.sessionId)
        } catch (error) {
          console.error('[keynav] model directory unavailable:', error)
        }
        if (directory !== undefined && directory !== null && plan.targets.length > 0) {
          let sawPending = false
          let stopped = false
          let settleTimer = undefined
          let watchTimer = undefined
          const stopWatching = () => {
            if (stopped) return
            stopped = true
            offDirectory()
            if (settleTimer !== undefined) clearTimeout(settleTimer)
            if (watchTimer !== undefined) clearTimeout(watchTimer)
            cleanups.delete(stopWatching)
          }
          let offDirectory = () => {}
          offDirectory = directory.store.subscribe(() => {
            if (cancelled) {
              stopWatching()
              return
            }
            const snapshot = directory.store.getSnapshot()
            if (snapshot.pending) {
              sawPending = true
              if (settleTimer !== undefined) {
                clearTimeout(settleTimer)
                settleTimer = undefined
              }
              return
            }
            if (!sawPending) return
            if (snapshot.status === 'error') {
              stopWatching()
              return
            }
            if (settleTimer !== undefined) clearTimeout(settleTimer)
            // The durable projection can lag the settled store briefly; firing
            // late and re-reading the snapshot avoids propagating the old model.
            settleTimer = setTimeout(async () => {
              stopWatching()
              const settled = directory.store.getSnapshot()
              if (settled.pending || settled.status === 'error' || !settled.current) return
              const failures = await propagateModel(ctx, settled.current, plan.targets)
              try {
                plan.input.notify(failures > 0 ? 'error' : 'info', t(failures > 0 ? 'modelPartial' : 'modelAll'))
              } catch (error) {
                console.error('[keynav] model sync notice failed:', error)
              }
            }, 1000)
          })
          watchTimer = setTimeout(stopWatching, 180000)
          cleanups.add(stopWatching)
        }
        const state = plan.input.state.getSnapshot()
        const end = state.draft.length
        controller.toggleSource('command', {
          trigger: '/',
          query: 'model',
          quoted: false,
          position: state.draft.trim() === '' ? 'leading' : 'inline',
          span: { start: end, end, draftRev: state.draftRev },
        })
        const generation = controller.menu.getSnapshot().generation
        if (!controller.menu.getSnapshot().open) {
          plan.input.notify('error', t('modelUnavailable'))
          return
        }
        let off = () => {}
        let timer = undefined
        const cleanup = () => {
          off()
          if (timer !== undefined) clearTimeout(timer)
          cleanups.delete(cleanup)
        }
        cleanups.add(cleanup)
        const check = () => {
          const menu = controller.menu.getSnapshot()
          if (!menu.open || menu.generation !== generation) {
            cleanup()
            return
          }
          const group = menu.groups.find(item => item.source === 'command')
          if (group === undefined || group.status !== 'ready') return
          const index = group.items.findIndex(item => item.name === 'model')
          cleanup()
          if (index < 0) {
            controller.dismiss()
            plan.input.focus()
            plan.input.notify('error', t('modelUnavailable'))
            return
          }
          controller.pick('command', index)
        }
        off = controller.menu.subscribe(check)
        timer = setTimeout(() => {
          cleanup()
          const menu = controller.menu.getSnapshot()
          if (menu.open && menu.generation === generation) {
            controller.dismiss()
            plan.input.focus()
            plan.input.notify('error', t('modelUnavailable'))
          }
        }, 5000)
        check()
      }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(open)
      else setTimeout(open, 0)
    }

    /**
     * Hand the keyboard to the composer, retrying while the Conversation mounts.
     * @param input - the Session's composer facade.
     * @param remaining - frames still allowed.
     */
    function ensureFocus(input, remaining) {
      const active = typeof document === 'undefined' ? null : document.activeElement
      if (active !== null && active !== undefined && active.isContentEditable === true) return
      try {
        input.focus()
      } catch (error) {
        console.error('[keynav] focus failed:', error)
        return
      }
      if (remaining > 0 && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => { ensureFocus(input, remaining - 1) })
      }
    }

    /**
     * Resolve what "focus the input box" means right now.
     *
     * Usually that is the presented Session's composer. When nothing is
     * presented — archiving the open conversation leaves the blank New Session
     * page behind — the plan restores the first row of the same workspace list
     * the session step uses, and focuses it once it is resident.
     * @param ctx - the browser context the plugin runs on.
     * @returns a focus plan, or undefined when there is nothing to focus.
     */
    function planFocus(ctx) {
      const layout = ctx.get('layout')
      const current = currentSession(ctx)
      if (current !== undefined) {
        const input = composerInput(ctx, current.id)
        return input === undefined ? undefined : { input, layout }
      }
      const workspace = ctx.get('uiWorkspace')
      if (workspace === undefined) return undefined
      const sequence = workspaceSequence(ctx, undefined)
      if (sequence === undefined || sequence.length === 0) return undefined
      const id = sequence[0]
      if (id === undefined) return undefined
      return { workspace, id, layout }
    }

    /**
     * Apply a focus plan, opening the target Session first when there was none.
     * @param plan - resolved composer facade, or the Session to restore.
     * @param ctx - the browser context the plugin runs on.
     */
    function applyFocus(plan, ctx) {
      if (plan.layout !== undefined) {
        try {
          plan.layout.selectPanel(null)
        } catch (error) {
          console.error('[keynav] returning to the Conversation failed:', error)
        }
      }
      if (plan.input !== undefined) {
        ensureFocus(plan.input, 10)
        return
      }
      try {
        plan.workspace.openSession(plan.id)
      } catch (error) {
        console.error('[keynav] restoring the Session failed:', error)
        return
      }
      // The composer exists only after the Session is retained and mounted.
      let frames = 0
      const wait = () => {
        const input = composerInput(ctx, plan.id)
        if (input !== undefined) {
          ensureFocus(input, 10)
          return
        }
        frames += 1
        if (frames < 60 && typeof requestAnimationFrame === 'function') requestAnimationFrame(wait)
      }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(wait)
    }

    /** Component-local stylesheet; the tokens are the host's, the classes are ours. */
    const STYLES = [
      '.kn-page{display:flex;flex-direction:column;flex:1;height:100%;min-height:0;min-width:0;box-sizing:border-box;',
      'color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);background:var(--dsw-alias-bg-base);}',
      '.kn-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-color:var(--dsw-alias-border-l3) transparent;}',
      '.kn-column{display:flex;flex-direction:column;gap:20px;width:100%;max-width:880px;margin:0 auto;box-sizing:border-box;',
      'padding:calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(24px,4vw,48px) 48px;}',
      '.kn-title{margin:0;font-size:20px;line-height:1.4;font-weight:600;color:var(--dsw-alias-label-primary);}',
      '.kn-subtitle{margin:8px 0 0;font-size:13px;line-height:1.6;color:var(--dsw-alias-label-tertiary);}',
      '.kn-card{display:flex;flex-direction:column;gap:4px;box-sizing:border-box;padding:8px 16px 12px;',
      'border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);}',
      '.kn-card-title{margin:8px 0 4px;font-size:13px;line-height:1.5;font-weight:600;color:var(--dsw-alias-label-secondary);}',
      '.kn-row{display:flex;align-items:center;gap:12px;min-height:32px;padding:2px 0;}',
      '.kn-label{flex:1;min-width:0;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-primary);}',
      '.kn-keys{display:inline-flex;align-items:center;gap:4px;flex:none;}',
      '.kn-kbd{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;box-sizing:border-box;',
      'padding:0 5px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);',
      'background:var(--dsw-alias-bg-layer-2);font-family:var(--dsw-font-family);font-size:11px;line-height:1;',
      'color:var(--dsw-alias-label-secondary);}',
      '.kn-unbound{font-size:12px;color:var(--dsw-alias-label-caption);}',
      '.kn-note{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-caption);}',
    ].join('')


    /** Remove the <mark> wrapped around the current hit, restoring plain text nodes. */
    function unwrapFindMark() {
      const mark = findMark
      findMark = undefined
      if (mark === undefined || mark === null) return
      try {
        const parent = mark.parentNode
        if (parent === null) return
        while (mark.firstChild !== null) parent.insertBefore(mark.firstChild, mark)
        parent.removeChild(mark)
        parent.normalize()
      } catch (error) {
        console.error('[keynav] clearing the search mark failed:', error)
      }
    }

    /**
     * Whether a hit's element is actually shown: not inside a folded
     * ([hidden] or collapsed process) group and generating boxes. Folded
     * process groups clip their body without [hidden] or visibility
     * changes, so rects alone pass while the text is never painted;
     * their header toggle's aria-expanded is the reliable signal.
     * @param element - the hit text node's parent element.
     * @returns true when the hit can be scrolled to and seen.
     */
    function isHitVisible(element) {
      if (element === null || element === undefined) return false
      if (element.closest('[hidden]') !== null) return false
      // Folded process groups clip their body without [hidden] or
      // visibility changes, so rects/checkVisibility still pass while the
      // text can never be seen. Their header toggle carries the state.
      const processBody = element.closest('[data-step-process-body]')
      if (processBody !== null) {
        let controller = null
        if (processBody.id) {
          try {
            controller = document.querySelector('button[aria-controls="' + CSS.escape(processBody.id) + '"]')
          } catch {
            controller = null
          }
        }
        if (controller !== null) {
          if (controller.getAttribute('aria-expanded') === 'false') return false
        } else {
          const group = element.closest('[data-step-process]')
          if (group !== null && group.querySelector('button[aria-expanded="false"]') !== null) return false
        }
      }
      if (typeof element.checkVisibility === 'function') {
        try {
          if (!element.checkVisibility({ checkVisibilityCSS: true })) return false
        } catch {
          // Fall through to the rect test below.
        }
      }
      return element.getClientRects().length > 0
    }

    /**
     * Collect text-node hits for a phrase inside the conversation scrollport,
     * descending into shadow roots. This searches exactly what is rendered,
     * which is the same content the user can see.
     * @param query - the phrase to find (already trimmed by the caller).
     * @returns up to 50 hits { node, at } in walk order.
     */
    function collectDomHits(query) {
      const needle = query.toLowerCase()
      if (needle === '' || typeof document === 'undefined') return []
      // The conversation column itself ([data-chat-flow]): never the whole
      // body, or the sidebar, status bar and this find bar's own counter
      // become phantom hits that steal the jump.
      const flowRoot = document.querySelector('[data-chat-flow]')
      const scrollRoot = flowRoot === null ? document.querySelector('[data-conversation-scroll]') : null
      const scroller = flowRoot ?? scrollRoot ?? document.body
      const hits = []
      // Composed-tree order: a shadow host's shadow content is walked at the
      // host's own position, so hit 1 is the first match in reading order.
      const walk = (parent) => {
        for (const child of parent.childNodes) {
          if (hits.length >= 50) return
          if (child.nodeType === 3) {
            const at = child.nodeValue.toLowerCase().indexOf(needle)
            if (at >= 0) hits.push({ node: child, at })
          } else if (child.nodeType === 1) {
            if (child.classList && child.classList.contains('kn-find')) continue
            if (child.shadowRoot) walk(child.shadowRoot)
            walk(child)
          }
        }
      }
      walk(scroller)
      return hits
    }

    /** Styles for the conversation find bar; rendered together with the bar itself. */
    const FIND_STYLES = [
      '.kn-find{display:inline-flex;align-items:center;gap:6px;max-width:100%;box-sizing:border-box;',
      'color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);}',
      '.kn-find-input{width:220px;max-width:42vw;min-width:110px;height:26px;box-sizing:border-box;padding:0 8px;',
      'border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);',
      'background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);',
      'font-family:var(--dsw-font-family);font-size:13px;line-height:1.4;outline:none;}',
      '.kn-find-input:focus{border-color:var(--dsw-alias-state-business-primary);}',
      '.kn-find-btn{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;box-sizing:border-box;',
      'padding:0 5px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);',
      'background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);',
      'font-family:var(--dsw-font-family);font-size:12px;line-height:1;cursor:pointer;}',
      '.kn-find-btn:hover{color:var(--dsw-alias-label-primary);}',
      '.kn-find-note{font-size:12px;line-height:1.4;color:var(--dsw-alias-label-caption);white-space:nowrap;}',
      '::highlight(keynav-find){background:#ffd54d;color:#1a1a1a;}',
    ].join('')

    /**
     * In-conversation find bar hosted in the composer dock. Typing only
     * records the query; searching happens on Enter (or the arrow buttons),
     * so page selection changes never interrupt typing or IME composition.
     * Hits are collected from the rendered conversation DOM text (including
     * shadow roots) and highlighted in place; only rendered content can match.
     * @param props - slot runtime props, including locale `t` and the injected faces.
     */
    function FindBar(props) {
      const t = props.t
      const bar = useSyncExternalStore(subscribeFindBar, findSnapshot)
      const inputRef = useRef(null)

      useEffect(() => {
        const mine = () => {
          const element = inputRef.current
          if (element !== null && element !== undefined) {
            element.focus()
            try {
              element.setSelectionRange(findCaret[0], findCaret[1])
            } catch {
              // Caret restore is best-effort.
            }
          }
        }
        findInputFocus = mine
        return () => {
          if (findInputFocus === mine) findInputFocus = undefined
        }
      }, [])

      useEffect(() => {
        if (!bar.open) return undefined
        const onTakeover = (event) => {
          if (event.isTrusted === false) return
          const target = event.target
          if (target instanceof Element && target.closest('.kn-find') !== null) return
          findUserTookOver = true
        }
        window.addEventListener('wheel', onTakeover, { capture: true, passive: true })
        window.addEventListener('touchmove', onTakeover, { capture: true, passive: true })
        window.addEventListener('pointerdown', onTakeover, { capture: true })
        window.addEventListener('keydown', onTakeover, { capture: true })
        return () => {
          window.removeEventListener('wheel', onTakeover, { capture: true })
          window.removeEventListener('touchmove', onTakeover, { capture: true })
          window.removeEventListener('pointerdown', onTakeover, { capture: true })
          window.removeEventListener('keydown', onTakeover, { capture: true })
        }
      }, [bar.open])

      useEffect(() => {
        if (!bar.open) return
        const element = inputRef.current
        if (element === null || element === undefined) return
        if (findFocusHandled !== bar.request) {
          findFocusHandled = bar.request
          element.focus()
          element.select()
        } else if (document.activeElement !== element) {
          element.focus()
          try {
            element.setSelectionRange(findCaret[0], findCaret[1])
          } catch {
            // Caret restore is best-effort.
          }
        }
      }, [bar.open, bar.request])

      if (!bar.open) return null

      const go = (backward) => {
        const query = bar.query.trim()
        if (query === '') {
          setFindStatus('')
          return
        }
        unwrapFindMark()
        findHighlighted = false
        if (findHitQuery !== query) {
          findHitQuery = query
          findHitIndex = -1
        }
        const hits = collectDomHits(query).filter(hit => isHitVisible(hit.node.parentElement))
        if (hits.length === 0) {
          findHitIndex = -1
          setFindStatus(t('findNotFound'))
          return
        }
        findHitIndex = backward
          ? (findHitIndex <= 0 ? hits.length - 1 : findHitIndex - 1)
          : (findHitIndex + 1) % hits.length
        setFindStatus(String(findHitIndex + 1) + '/' + String(hits.length))
        const token = ++findPaintToken
        findUserTookOver = false
        const startWatchdog = () => {
          if (findRepaintTimer !== undefined) clearInterval(findRepaintTimer)
          const repaintId = setInterval(() => {
            if (token !== findPaintToken || !findBarState.snapshot.open) {
              clearInterval(repaintId)
              if (findRepaintTimer === repaintId) findRepaintTimer = undefined
              return
            }
            if (findUserTookOver) return
            let alive = false
            try {
              if (findMark !== undefined && findMark !== null) {
                alive = findMark.isConnected
              } else {
                alive = findSelection !== undefined && findSelection !== null
                  && findSelection.rangeCount > 0
                  && findSelection.getRangeAt(0).startContainer.isConnected
              }
            } catch {
              alive = false
            }
            if (!alive) {
              paint(0)
            } else {
              // Selection survived but the host may have scrolled it away
              // (anchoring/follow): pull it back to centre without repainting.
              try {
                const sel = findSelection
                if (sel !== null && sel !== undefined && sel.rangeCount > 0) {
                  const rect = sel.getRangeAt(0).getClientRects()[0]
                  const host = findScroller(sel.getRangeAt(0).startContainer.parentElement) ?? document.documentElement
                  if (rect !== undefined) {
                    const hRect = host.getBoundingClientRect()
                    const centre = hRect.top + hRect.height / 2
                    if (Math.abs((rect.top + rect.height / 2) - centre) > 120) {
                      host.scrollTop += (rect.top - hRect.top) - host.clientHeight / 2 + rect.height / 2
                    }
                  }
                }
              } catch {
                // Correction is best-effort.
              }
            }
          }, 1000)
          findRepaintTimer = repaintId
        }
        // The conversation's own scrollport, resolved exactly like the
        // host viewport does: the enclosing [data-conversation-scroll]
        // when present, otherwise the column's parent list element.
        // Guessing by overflow heuristically kept picking wrappers that
        // do not actually scroll the conversation.
        const findScroller = (start) => {
          const column = document.querySelector('[data-chat-flow]')
          const hostScroller = column === null ? null
            : (column.closest('[data-conversation-scroll]') ?? column.parentElement)
          if (hostScroller !== null && hostScroller !== undefined
            && hostScroller.scrollHeight > hostScroller.clientHeight + 1) return hostScroller
          const owned = document.querySelector('[data-conversation-scroll]')
          if (owned !== null && owned.scrollHeight > owned.clientHeight + 1) return owned
          let found = null
          let node = start
          while (node !== null && node !== undefined) {
            if (node.nodeType === 1) {
              const style = window.getComputedStyle(node)
              if ((style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowY === 'overlay')
                && node.scrollHeight > node.clientHeight + 1 && node.clientHeight >= 200) found = node
            }
            node = node.parentElement ?? node.getRootNode()?.host ?? null
          }
          return found ?? hostScroller ?? owned
        }
        // Release the host's paging preservation before jumping: once a
        // jump near the top starts history paging, the viewport owner
        // restores its captured anchor on every layout change and fights
        // further programmatic scrolls, because only a real reader
        // gesture (wheel/pointer/scroll-key) stops preservation. A
        // synthetic wheel event on the scroller runs that same host
        // intent path without scrolling by itself.
        try {
          const intentTarget = findScroller(hits[findHitIndex].node.parentElement)
            ?? document.querySelector('[data-chat-flow]')?.parentElement
          intentTarget?.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true }))
        } catch (error) {
          console.error('[keynav] releasing scroll preservation failed:', error)
        }
        // Native find first: the browser scrolls to and selects the next
        // match itself, which host anchoring/folding cannot fight the way
        // it fights manual scrollTop writes. The DOM list above only
        // keeps the counter honest. The selection is first collapsed onto
        // the intended hit so the unscoped native search can only ever
        // land there — never on the sidebar, status bar, or this bar.
        if (typeof window.find === 'function') {
          let found = false
          let intended
          try {
            intended = hits[findHitIndex]
            const anchorRange = document.createRange()
            if (backward) {
              anchorRange.setStart(intended.node, intended.at + query.length)
              anchorRange.collapse(false)
            } else {
              anchorRange.setStart(intended.node, intended.at === 0 ? 0 : intended.at - 1)
              anchorRange.collapse(true)
            }
            const preSelection = window.getSelection()
            preSelection?.removeAllRanges()
            preSelection?.addRange(anchorRange)
            found = window.find(query, false, backward, true)
            if (found) {
              const check = window.getSelection()
              const range0 = check !== null && check.rangeCount > 0 ? check.getRangeAt(0) : undefined
              const onIntended = range0 !== undefined
                && range0.startContainer === intended.node
                && range0.startOffset === intended.at
              if (!onIntended) found = false
            }
          } catch (error) {
            console.error('[keynav] native find failed:', error)
            found = false
          }
          if (found) {
            try {
              const selection = window.getSelection()
              if (selection !== null && selection.rangeCount > 0) {
                findSelection = selection
                try {
                  if (typeof window.Highlight === 'function' && typeof CSS !== 'undefined' && CSS.highlights) {
                    CSS.highlights.set('keynav-find', new window.Highlight(selection.getRangeAt(0).cloneRange()))
                  }
                } catch { /* the native selection alone still shows the hit */ }
                findHighlighted = true
                setFindStatus(String(findHitIndex + 1) + '/' + String(hits.length))
              }
            } catch (error) {
              console.error('[keynav] recording the native find selection failed:', error)
            }
            if (findHighlighted) {
              startWatchdog()
              // Native find selects the hit, but the host's scroll
              // anchoring can pull the viewport back afterwards. Enforce
              // the landing over a few frames until the selection is
              // actually centred in its scrollport.
              const ensureLanded = (attemptsLeft) => {
                if (token !== findPaintToken || findUserTookOver) return
                const sel = window.getSelection()
                if (sel === null || sel.rangeCount === 0) return
                const rect = sel.getRangeAt(0).getClientRects()[0]
                if (rect === undefined) return
                const host = findScroller(intended.node.parentElement) ?? document.documentElement
                const hRect = host.getBoundingClientRect()
                const centre = hRect.top + hRect.height / 2
                const distance = Math.abs((rect.top + rect.height / 2) - centre)
                if (distance > 120 && attemptsLeft > 0) {
                  host.scrollTop += (rect.top - hRect.top) - host.clientHeight / 2 + rect.height / 2
                  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => ensureLanded(attemptsLeft - 1))
                  else ensureLanded(attemptsLeft - 1)
                  return
                }
              }
              if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => ensureLanded(3))
              else ensureLanded(3)
              // Host anchoring/fold can drift the landing seconds later;
              // re-check a few times and pull it back if it drifted.
              for (const delay of [300, 800, 1500]) {
                setTimeout(() => ensureLanded(2), delay)
              }
              return
            }
          }
        }
        const hit = hits[findHitIndex]
        const element = hit.node.parentElement
        // The match's own range rect, not its parent element's: the parent
        // can be a whole message tall, and centering that lands far away
        // from the matched words.
        let range
        try {
          range = document.createRange()
          range.setStart(hit.node, hit.at)
          range.setEnd(hit.node, hit.at + query.length)
        } catch (error) {
          console.error('[keynav] building the search hit range failed:', error)
          range = undefined
        }
        const rangeRects = range === undefined ? [] : range.getClientRects()
        const targetRect = rangeRects.length > 0
          ? rangeRects[0]
          : (element !== null && element !== undefined ? element.getBoundingClientRect() : undefined)
        const scroller = element !== null && element !== undefined ? findScroller(element) : null
        // Native scrolling first: it scrolls every scrollable ancestor in
        // the composed tree (nested scrollers, shadow hosts) the way the
        // browser itself would, which manual scrollTop math on a guessed
        // container kept missing. The paint phase below re-centres on the
        // exact matched text if the parent block landed off-centre.
        if (element !== null && element !== undefined && typeof element.scrollIntoView === 'function') {
          element.scrollIntoView({ block: 'center' })
        } else if (scroller !== null && scroller !== undefined && targetRect !== undefined) {
          const sRect = scroller.getBoundingClientRect()
          scroller.scrollTop += (targetRect.top - sRect.top) - scroller.clientHeight / 2 + targetRect.height / 2
        }
        // Paint after the scroll settles: the jump can make the host
        // fold/unfold rows, detaching the pre-scroll range and changing
        // which hits are visible. Re-locate on the fresh DOM the hit
        // nearest the viewport centre — the one just scrolled to — and
        // paint only that, through its own tree's selection (shadow
        // ranges do not paint through the document selection or highlight
        // registry). The index and counter stay owned by go(); paint
        // never re-derives them, so it cannot snap the cycle back.
        const paint = (attemptsLeft) => {
          if (token !== findPaintToken) return
          unwrapFindMark()
          const fresh = collectDomHits(query).filter(candidate => isHitVisible(candidate.node.parentElement))
          if (fresh.length === 0) return
          const host = scroller ?? document.documentElement
          const hRect = host.getBoundingClientRect()
          const centre = hRect.top + hRect.height / 2
          let best = fresh[0]
          let bestRect
          let bestDistance = Infinity
          for (const candidate of fresh) {
            let rect
            try {
              const candidateRange = document.createRange()
              candidateRange.setStart(candidate.node, candidate.at)
              candidateRange.setEnd(candidate.node, candidate.at + query.length)
              rect = candidateRange.getClientRects()[0]
            } catch {
              rect = undefined
            }
            if (rect === undefined) continue
            const distance = Math.abs((rect.top + rect.height / 2) - centre)
            if (distance < bestDistance) {
              bestDistance = distance
              best = candidate
              bestRect = rect
            }
          }
          if (attemptsLeft > 0 && !findUserTookOver && bestDistance > 120) {
            // Off-centre after the jump (parent-block centring, host
            // fold/anchor settling): re-scroll natively to the fresh hit
            // and retry — layout keeps changing for a few frames while
            // folded groups unfold around the target.
            const bestElement = best.node.parentElement
            if (bestElement !== null && bestElement !== undefined && typeof bestElement.scrollIntoView === 'function') {
              bestElement.scrollIntoView({ block: 'center' })
            } else if (bestRect !== undefined) {
              host.scrollTop += (bestRect.top - hRect.top) - host.clientHeight / 2 + bestRect.height / 2
            }
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => paint(attemptsLeft - 1))
            else paint(attemptsLeft - 1)
            return
          }
          try {
            const freshRange = document.createRange()
            freshRange.setStart(best.node, best.at)
            freshRange.setEnd(best.node, best.at + query.length)
            // Primary paint: wrap the matched text in a <mark>. An element
            // in the tree stays visible regardless of focus, host selection
            // handling, or which tree the text lives in — unlike Selection
            // and CSS highlights, which kept vanishing here. The other
            // routes below remain as independent fallbacks.
            try {
              const mark = document.createElement('mark')
              mark.className = 'keynav-find-hit'
              mark.style.cssText = 'background:#ffd54d;color:#1a1a1a;border-radius:2px;'
              freshRange.surroundContents(mark)
              findMark = mark
              findHighlighted = true
            } catch (error) {
              console.error('[keynav] marking the search hit failed:', error)
            }
            const root = best.node.getRootNode()
            // Each painting route in its own try: one unsupported tree
            // must not abort the others.
            if (root !== document && root !== null && root !== undefined && typeof root.getSelection === 'function') {
              try {
                const shadowSelection = root.getSelection()
                shadowSelection?.removeAllRanges()
                shadowSelection?.addRange(freshRange)
                findSelection = shadowSelection
                findHighlighted = true
              } catch (error) {
                console.error('[keynav] shadow highlighting failed:', error)
              }
            }
            try {
              if (typeof window.Highlight === 'function' && typeof CSS !== 'undefined' && CSS.highlights) {
                CSS.highlights.set('keynav-find', new window.Highlight(freshRange))
                findHighlighted = true
              }
            } catch (error) {
              console.error('[keynav] CSS highlighting failed:', error)
            }
            try {
              const selection = window.getSelection()
              selection?.removeAllRanges()
              selection?.addRange(freshRange)
              findSelection = selection
              findHighlighted = true
            } catch (error) {
              console.error('[keynav] selection highlighting failed:', error)
            }
          } catch (error) {
            console.error('[keynav] highlighting the search hit failed:', error)
          }
        }
        const schedulePaint = (attemptsLeft) => {
          const run = () => {
            try {
              paint(attemptsLeft)
            } catch (error) {
              console.error('[keynav] find paint failed:', error)
            }
          }
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => requestAnimationFrame(run))
          } else {
            run()
          }
        }
        schedulePaint(1)
        // The host can re-render rows a beat after the jump (fold policy,
        // late layout), detaching the painted range. Repaint once more
        // after that settles (no further scrolling); the token keeps
        // stale paints out.
        setTimeout(() => schedulePaint(0), 350)
        startWatchdog()
      }

      const close = () => {
        findPaintToken += 1
        if (findRepaintTimer !== undefined) {
          clearInterval(findRepaintTimer)
          findRepaintTimer = undefined
        }
        setFindBarOpen(false)
        unwrapFindMark()
        if (findHighlighted) {
          findHighlighted = false
          try {
            findSelection?.removeAllRanges()
          } catch {
            // Nothing to clear; closing still proceeds.
          }
          findSelection = undefined
          try {
            CSS.highlights?.delete('keynav-find')
          } catch {
            // Nothing to clear; closing still proceeds.
          }
          try {
            window.getSelection()?.removeAllRanges()
          } catch {
            // Nothing to clear; closing still proceeds.
          }
        }
        if (props.refocusComposer) props.refocusComposer()
      }

      return h('span', { className: 'kn-find' },
        h('style', null, FIND_STYLES),
        h('input', {
          ref: inputRef,
          className: 'kn-find-input',
          type: 'text',
          value: bar.query,
          placeholder: t('findPlaceholder'),
          'aria-label': t('conversationSearch'),
          onChange: (event) => {
            const text = event.target.value
            findCaret = [event.target.selectionStart ?? text.length, event.target.selectionEnd ?? text.length]
            setFindQuery(text)
            findHitQuery = ''
            findHitIndex = -1
            unwrapFindMark()
            findHighlighted = false
            findPaintToken += 1
            setFindStatus('')
          },
          onKeyDown: (event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.stopPropagation()
              go(event.shiftKey === true)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              close()
            }
          },
        }),
        bar.status !== '' ? h('span', { className: 'kn-find-note' }, bar.status) : null,
        h('button', {
          type: 'button',
          className: 'kn-find-btn',
          'aria-label': t('findPrevious'),
          title: t('findPrevious'),
          onClick: () => go(true),
        }, '↑'),
        h('button', {
          type: 'button',
          className: 'kn-find-btn',
          'aria-label': t('findNext'),
          title: t('findNext'),
          onClick: () => go(false),
        }, '↓'),
        h('button', {
          type: 'button',
          className: 'kn-find-btn',
          'aria-label': t('findClose'),
          title: t('findClose'),
          onClick: close,
        }, '×'),
        )
    }

    /**
     * Sidebar row icon: an arrow-key cap.
     * @param props - requested square edge and whether this panel is selected.
     */
    function PanelIcon(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 20
      const edge = props.active === true ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)'
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block' },
      },
      h('rect', {
        x: 6, y: 6, width: 24, height: 24, rx: 7,
        style: { fill: 'none', stroke: edge, strokeWidth: 2.4 },
      }),
      h('path', {
        d: 'M14 15l4-4 4 4',
        style: {
          fill: 'none',
          stroke: 'var(--dsw-alias-state-business-primary)',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      }),
      h('path', {
        d: 'M14 21l4 4 4-4',
        style: {
          fill: 'none',
          stroke: 'var(--dsw-alias-state-business-primary)',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      }))
    }

    /**
     * The panel page: the three behaviours with their effective keycaps.
     * @param props - slot runtime props, the `locale: NS` seat, and the catalog.
     */
    function KeyNavPage(props) {
      const t = props.t
      const catalog = props.catalog
      const fixedCatalog = props.fixedCatalog
      const entries = useSyncExternalStore(catalog.subscribe, catalog.getSnapshot)
      const fixedEntries = useSyncExternalStore(fixedCatalog.subscribe, fixedCatalog.getSnapshot)

      const keycaps = (id) => {
        const entry = entries.find(candidate => candidate.id === id)
          ?? fixedEntries.find(candidate => candidate.id === id)
        const keys = entry === undefined ? undefined : entry.keys
        if (keys === undefined || keys.length === 0) return h('span', { className: 'kn-unbound' }, t('unbound'))
        return h('span', { className: 'kn-keys' },
          keys.map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key)))
      }
      const row = (id, labelKey) => h('div', { className: 'kn-row' },
        h('span', { className: 'kn-label' }, t(labelKey)),
        keycaps(id))

      /** Fixed key list for the Host-registered global hotkey (not in the shortcut catalog). */
      const globalRow = h('div', { className: 'kn-row' },
        h('span', { className: 'kn-label' }, t('globalToggle')),
        h('span', { className: 'kn-keys' },
          ['Ctrl', 'Alt', 'D'].map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key))))

      return h('div', { className: 'kn-page' },
        h('style', null, STYLES),
        h('div', { className: 'kn-scroll' },
          h('div', { className: 'kn-column' },
            h('header', null,
              h('h1', { className: 'kn-title' }, t('title')),
              h('p', { className: 'kn-subtitle' }, t('subtitle'))),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionSearch')),
              row(CONVERSATION_SEARCH, 'conversationSearch'),
              h('p', { className: 'kn-note' }, t('searchHint'))),

            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionPanels')),
              row(PANEL_PREVIOUS, 'panelPrevious'),
              row(PANEL_NEXT, 'panelNext')),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionSessions')),
              row(SESSION_PREVIOUS, 'sessionPrevious'),
              row(SESSION_NEXT, 'sessionNext'),
              h('div', { className: 'kn-row' },
                h('span', { className: 'kn-label' }, t('sessionFirst')),
                h('span', { className: 'kn-keys' },
                  ['Alt', 'Home'].map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key)))),
              h('div', { className: 'kn-row' },
                h('span', { className: 'kn-label' }, t('sessionLast')),
                h('span', { className: 'kn-keys' },
                  ['Alt', 'End'].map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key)))),
              h('div', { className: 'kn-row' },
                h('span', { className: 'kn-label' }, t('sessionMessagePrevious')),
                h('span', { className: 'kn-keys' },
                  ['Shift', '↑'].map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key)))),
              h('div', { className: 'kn-row' },
                h('span', { className: 'kn-label' }, t('sessionMessageNext')),
                h('span', { className: 'kn-keys' },
                  ['Shift', '↓'].map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key)))),
              h('p', { className: 'kn-note' }, t('messageSessionHint'))),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionQuestion')),
              h('div', { className: 'kn-row' },
                h('span', { className: 'kn-label' }, t('questionPick')),
                h('span', { className: 'kn-keys' },
                  ['1', '…', '9'].map((key, index) => h('kbd', { key: `${key}-${index}`, className: 'kn-kbd' }, key)))),
              h('p', { className: 'kn-note' }, t('questionHint'))),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionInput')),
              row(FOCUS_INPUT, 'focusInput')),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionMessages')),
              row(MESSAGE_PREVIOUS, 'messagePrevious'),
              row(MESSAGE_NEXT, 'messageNext'),
              h('p', { className: 'kn-note' }, t('historyHint'))),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionModel')),
              row(MODEL_SELECT, 'modelSelect'),
              h('p', { className: 'kn-note' }, t('modelHint'))),
            h('section', { className: 'kn-card' },
              h('h2', { className: 'kn-card-title' }, t('sectionGlobal')),
              globalRow,
              h('p', { className: 'kn-note' }, t('globalNote'))),
            h('p', { className: 'kn-note' }, t('desktopOnly')))))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'keynav: dictionaries')
        const t = ctx.locale.bind(NS)

        // Effective keycaps, read back from the shared catalogs so a rebind shows
        // here without this plugin tracking the preference store.
        const shortcutSource = (name) => ({
          getSnapshot: () => {
            const shortcuts = ctx.get('shortcuts')
            return shortcuts === undefined || shortcuts[name] === undefined
              ? EMPTY_CATALOG
              : shortcuts[name].getSnapshot()
          },
          subscribe: (listener) => {
            const shortcuts = ctx.get('shortcuts')
            if (shortcuts === undefined || shortcuts[name] === undefined) return () => {}
            return shortcuts[name].subscribe(listener)
          },
        })
        const catalog = shortcutSource('catalog')
        const fixedCatalog = shortcutSource('fixedCatalog')

        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ catalog, fixedCatalog }),
        }, KeyNavPage)), 'keynav: panel page')

        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 40,
          label: () => t('panel'),
          locale: NS,
        }, PanelIcon)), 'keynav: sidebar entry')
        ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'keynav-find',
          order: 2,
          locale: NS,
          inject: () => ({
            refocusComposer: () => focusSearchComposer(ctx, findBarState.snapshot.sessionId),
          }),
        }, FindBar)), 'keynav: conversation find bar')
        ctx.inject(['shortcuts', 'layout', 'sessions', 'workspaces', 'uiWorkspace', 'uiConversation', 'inputTriggers', 'uiSession:sessionStatus', 'uiSession'], (scope) => {
          const messageMemory = new Map()
          const modelCleanups = new Set()
          scope.effect(() => () => {
            messageMemory.clear()
            for (const cleanup of [...modelCleanups]) cleanup()
          }, 'keynav: message and model state')
          // Desktop Windows/macOS deliver accepted chords before local handlers,
          // so `regions` and `modals` never constrain that path: an open dialog or
          // a terminal has to stand aside here.
          const standsAside = (context) => context !== undefined && context !== null
            && ((context.modal !== null && context.modal !== undefined) || context.region === 'terminal')

          /** Desktop-only arrow default: Web/Linux reject bare arrow keys. */
          const arrows = (code, modifiers) => ({
            'desktop:macos': { code, modifiers },
            'desktop:windows': { code, modifiers },
          })

          const register = (id, labelKey, aliases, defaults, plan) => scope.effect(() => {
            try {
              return scope.shortcuts.register({
                id,
                label: () => t(labelKey),
                aliases,
                defaults,
                regions: ['page', 'editable'],
                modals: [],
                resolve: (context) => {
                  if (standsAside(context)) return { status: 'pass' }
                  const resolved = plan()
                  if (resolved === undefined) return { status: 'blocked', reason: t('noSession') }
                  return { status: 'handled', run: () => { resolved.run() } }
                },
              })
            } catch (error) {
              // One rejected declaration must not take the panel and the other
              // commands down with it.
              console.error(`[keynav] cannot register ${id}:`, error)
              return () => {}
            }
          }, `keynav: ${id}`)

          register(PANEL_PREVIOUS, 'panelPrevious', ['previous panel', 'plugin area up'],
            arrows('ArrowUp', ['primary']), () => {
              const target = planPanel(scope, -1)
              return target === undefined ? undefined : { run: () => { applyPanel(target) } }
            })
          register(PANEL_NEXT, 'panelNext', ['next panel', 'plugin area down'],
            arrows('ArrowDown', ['primary']), () => {
              const target = planPanel(scope, 1)
              return target === undefined ? undefined : { run: () => { applyPanel(target) } }
            })
          register(SESSION_PREVIOUS, 'sessionPrevious', ['previous session', 'session area up'],
            arrows('ArrowUp', ['alt']), () => {
              const target = planSession(scope, -1)
              return target === undefined ? undefined : { run: () => { applySession(target) } }
            })
          register(SESSION_NEXT, 'sessionNext', ['next session', 'session area down'],
            arrows('ArrowDown', ['alt']), () => {
              const target = planSession(scope, 1)
              return target === undefined ? undefined : { run: () => { applySession(target) } }
            })


          register(FOCUS_INPUT, 'focusInput', ['focus input', 'focus composer'], {
            'desktop:macos': { code: 'KeyJ', modifiers: ['primary'] },
            'desktop:windows': { code: 'KeyJ', modifiers: ['primary'] },
            'desktop:linux': { code: 'KeyJ', modifiers: ['primary'] },
            'web:macos': { code: 'KeyJ', modifiers: ['primary', 'alt'] },
            'web:windows': { code: 'KeyJ', modifiers: ['primary', 'alt'] },
          }, () => {
            const target = planFocus(scope)
            return target === undefined ? undefined : { run: () => { applyFocus(target, scope) } }
          })
          register(MODEL_SELECT, 'modelSelect', ['select model', 'model selector', 'switch model'], {
            'desktop:macos': { code: 'KeyM', modifiers: ['primary'] },
            'desktop:windows': { code: 'KeyM', modifiers: ['primary'] },
            'desktop:linux': { code: 'KeyM', modifiers: ['primary'] },
            'web:macos': { code: 'KeyM', modifiers: ['primary', 'alt'] },
            'web:windows': { code: 'KeyM', modifiers: ['primary', 'alt'] },
          }, () => {
            const target = planModel(scope)
            return target === undefined ? undefined : { run: () => { applyModel(target, scope, t, modelCleanups) } }
          })

          register(CONVERSATION_SEARCH, 'conversationSearch', ['search conversation', 'find in conversation', 'find'], {
            'desktop:macos': { code: 'KeyF', modifiers: ['primary'] },
            'desktop:windows': { code: 'KeyF', modifiers: ['primary'] },
            'desktop:linux': { code: 'KeyF', modifiers: ['primary'] },
            'web:macos': { code: 'KeyF', modifiers: ['primary', 'alt'] },
            'web:windows': { code: 'KeyF', modifiers: ['primary', 'alt'] },
          }, () => {
            const target = planSearch(scope)
            return target === undefined ? undefined : { run: () => { applySearch(target) } }
          })

          // Number keys 1-9 pick the matching option when DSH asks a question.
          // A fixed local listener (like Alt+Home/End) keeps this independent
          // of the host shortcut catalog and AltGraph/IME behavior. Typing
          // inside any text input (custom answer field or composer) always
          // belongs to that input, never to the option shortcuts.
          scope.effect(() => {
            const onKeyDown = (event) => {
              if (document.querySelector('[data-question-key]') === null) return
              if (event.repeat || event.isComposing) return
              if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
              const match = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
                || /^([1-9])$/.exec(event.key)
              if (match === null) return
              const target = event.target
              if (target instanceof Element && (
                target.closest('.xterm') !== null
                || target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null
              )) return
              if (document.querySelector('[data-shortcut-modal], [role="dialog"][aria-modal="true"]') !== null) return
              if (!pickQuestionOption(Number(match[1]))) return
              event.preventDefault()
              event.stopImmediatePropagation()
            }
            window.addEventListener('keydown', onKeyDown, true)
            return () => { window.removeEventListener('keydown', onKeyDown, true) }
          }, 'keynav: numbered question answers')

          // Shift+Up/Down jump between green-dot unread conversations in
          // this workspace. Fixed local keys so the host shortcut bridge and
          // Ctrl+Alt AltGraph behavior never interfere.
          scope.effect(() => {
            const onKeyDown = (event) => {
              const down = event.key === 'ArrowDown' || event.code === 'ArrowDown'
              const up = event.key === 'ArrowUp' || event.code === 'ArrowUp'
              if (!down && !up) return
              if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return
              if (event.repeat) return
              const target = event.target
              if (target instanceof Element && target.closest('.xterm') !== null) return
              if (document.querySelector('[data-shortcut-modal], [role="dialog"][aria-modal="true"]') !== null) return
              if (!jumpToGreenDotRow(scope, down ? 1 : -1)) return
              event.preventDefault()
              event.stopImmediatePropagation()
            }
            window.addEventListener('keydown', onKeyDown, true)
            return () => { window.removeEventListener('keydown', onKeyDown, true) }
          }, 'keynav: green-dot session jumps')

          // Alt+Home / Alt+End jump to the first or last Session of the current
          // workspace. DSH reserves Home/End nowhere in its catalog (they are not
          // physical codes there), so the plugin owns these two keys.
          scope.effect(() => {
            const onKeyDown = (event) => {
              if (event.key !== 'Home' && event.key !== 'End') return
              if (!event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return
              if (event.isComposing || event.repeat) return
              const target = event.target
              if (target instanceof Element && target.closest('.xterm') !== null) return
              if (document.querySelector('[data-shortcut-modal], [role="dialog"][aria-modal="true"]') !== null) return
              const plan = planSessionEdge(scope, event.key === 'Home' ? 'first' : 'last')
              if (plan === undefined) return
              event.preventDefault()
              event.stopPropagation()
              if (!plan.same) applySession(plan)
            }
            window.addEventListener('keydown', onKeyDown, true)
            return () => { window.removeEventListener('keydown', onKeyDown, true) }
          }, 'keynav: session first/last keys')

          // Bare arrows are fixed local input, not editable application bindings:
          // the shortcut service reserves them for text editing on Web/Linux.
          // The observer runs after local controls, so an open trigger menu or
          // IME composition has already consumed/composed the key.
          for (const [id, labelKey, code, delta] of [
            [MESSAGE_PREVIOUS, 'messagePrevious', 'ArrowUp', -1],
            [MESSAGE_NEXT, 'messageNext', 'ArrowDown', 1],
          ]) {
            scope.effect(() => scope.shortcuts.registerFixed({
              id,
              label: () => t(labelKey),
              keys: [delta < 0 ? '↑' : '↓'],
              bindings: [{ code, modifiers: [] }],
              group: 'input',
            }), `keynav: ${id} reference`)
          }
          scope.effect(() => scope.shortcuts.observeFixedInput((input) => {
            if (input.type !== 'keydown') return
            const { gesture, context } = input
            if (gesture.composing || gesture.defaultPrevented || gesture.repeat) return
            if (gesture.control || gesture.alt || gesture.shift || gesture.meta) return
            if (context.modal !== null || context.region !== 'editable') return
            const delta = gesture.code === 'ArrowUp' ? -1 : gesture.code === 'ArrowDown' ? 1 : 0
            if (delta === 0) return
            const plan = planMessage(scope, delta, context.target, messageMemory)
            if (plan === undefined) return
            input.consume()
            try {
              applyMessage(plan, messageMemory)
            } catch (error) {
              console.error('[keynav] recalling a message failed:', error)
            }
          }), 'keynav: message history input')
        })
      },
    }
  },
})
