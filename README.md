# 椰浪方块 · Coconut Tide

一个带着沙滩、海浪和椰子味道的网页版俄罗斯方块小游戏。
游戏逻辑用纯 JavaScript 实现，没有构建步骤、没有第三方运行时依赖，打开 `index.html` 就能玩。

## 玩法

让方块一路落下，填满一整行，浪花就会把它冲走并得分；方块堆到顶就结束啦。

| 操作 | 按键 |
| --- | --- |
| 左右移动 | `←` / `→`（或 `A` / `D`） |
| 缓慢下落 | `↓`（或 `S`） |
| 顺时针旋转 | `↑`（或 `X`） |
| 逆时针旋转 | `Z` |
| 直接落到底 | `空格` |
| 暂存 / 换出方块 | `C`（或 `Shift`） |
| 暂停 / 继续 | `P`（或 `Esc`） |

触屏设备上，页面下方会显示方向、旋转、直落、暂存按键；开始界面、暂停界面、结束界面和玩法说明都已内置。

### 规则与计分

- 一次消 1 / 2 / 3 / 4 行分别得 100 / 300 / 500 / 800 分，再乘以当前等级。
- 连续消行有连击奖励（50 × 连击数 × 等级）；软降每格 1 分，直降每格 2 分。
- 每累计消 10 行升一级，下落速度随等级加快。
- 方块按 7-bag 随机出块，旋转采用 SRS 墙踢规则，落地前有 0.5 秒锁定延迟。
- 最高分与声音开关保存在浏览器的 `localStorage` 中。

## 运行

不需要安装任何依赖：

```bash
# 方式一：直接用浏览器打开 index.html
# 方式二：起一个本地静态服务器
npm start          # 等价于 python3 -m http.server 8080
# 然后访问 http://localhost:8080
```

> 游戏使用 ES Modules，直接双击 `index.html` 在部分浏览器里可能受 `file://` 限制；
> 用本地静态服务器打开最稳妥。

### 中文说明：怎么运行游戏

1. 进入项目目录（例如 `cd test`）。
2. 启动本地静态服务器：`npm start`，或者直接运行 `python3 -m http.server 8080`。这个游戏没有第三方依赖，所以不需要先执行 `npm install`。
3. 在浏览器中打开 <http://localhost:8080>，等开始界面出现后点击「开始」即可游玩。
4. 想换端口的话，把命令里的 `8080` 改成别的数字，再访问对应的 `http://localhost:端口` 即可。
5. 如果直接双击 `index.html` 打开后页面空白或按键没反应，说明浏览器拦截了 `file://` 下的 ES Modules，改用第 2 步的本地服务器方式即可。

## 测试

游戏规则与 DOM 分开，所以核心逻辑可以在 Node.js 里直接跑单元测试（需要 Node 18+）：

```bash
npm test           # 等价于 node --test tests/
```

覆盖：7-bag 出块、出生位置、左右撞墙、SRS 墙踢旋转、幽灵落点、硬降 / 软降计分、
消行与连击、四行消除、升级、暂存规则、重力与锁定延迟、暂停、堆顶判负等。

## 项目结构

```
.
├── index.html            # 页面骨架：背景场景、棋盘、HUD、各个界面、玩法说明
├── css/
│   └── style.css         # 全部样式（配色变量、布局、响应式、动效）
├── js/
│   ├── pieces.js         # 方块形状、配色、SRS 旋转与墙踢数据
│   ├── game.js           # 纯游戏逻辑：棋盘、出块、移动、消行、计分、事件
│   ├── renderer.js       # Canvas 绘制：棋盘、幽灵、下一个、暂存
│   ├── audio.js          # Web Audio 合成音效（无音频文件）
│   └── main.js           # 入口：主循环、键盘 / 触屏输入、界面与按钮绑定
├── assets/
│   └── favicon.svg       # 站点图标
├── tests/
│   └── game.test.mjs     # node:test 单元测试
├── package.json          # 脚本（start / test），无运行依赖
└── README.md
```

### 模块之间怎么配合

```
键盘 / 触屏 (main.js)
        │  调用 move / rotate / softDrop / hardDrop / holdPiece
        ▼
   Tetris 游戏状态 (game.js + pieces.js)  ──events──►  main.js 处理消行、升级、结束 + 音效
        │  只读状态
        ▼
   Renderer (renderer.js)  ──►  <canvas> 棋盘 / 下一个 / 暂存
```

- `game.js` 不碰 DOM，可以在 Node.js 中单独测试。
- `main.js` 每一帧收集 `game.drainEvents()`，刷新 HUD、切换开始 / 暂停 / 结束界面。
- `renderer.js` 只读游戏状态，不修改任何数据。

## 浏览器支持

现代浏览器（Chrome / Edge / Firefox / Safari 的近期版本）。使用了 ES Modules、Canvas 2D、`<dialog>`、`aspect-ratio` 与 `ResizeObserver`。

## License

MIT

ask mode
