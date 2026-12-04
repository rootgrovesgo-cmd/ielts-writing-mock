# 雅思学术类写作 / 阅读 / 听力模考与口语练习（线上 / 本地）

面向雅思教师：给学生发**一个链接**即可模考。品牌为 **Rosette Exclusive Mock Exam**，界面仿照雅思机考（computer-delivered）。中文操作提示 + 英文试题；答卷保存到服务器磁盘。写作还可选同步到 **Notion** 数据库。

**学生微信话术（可直接转发）：**  
打开链接 → 选「写作」「阅读」或「听力」模考，或进入「听写训练」练高频答案词，或点右上角「口语题库」练习 /「我的记录」查看已交答卷（可回到机考界面回顾，但不能改答案） → 填姓名和老师提供的邀请码 → 开始。阅读和听力交卷后会显示分数，并可查看错题与解析；听力还可回放录音和查看文本。已交的写作、阅读和听力都会出现在「我的记录」里；每做完一套会点亮一只像素皮卡丘，并在后面跟上评分（阅读和听力按作答自动评分，写作由教师在后台手动评分，未评时显示「待评分」）。听写练错的词，以及听力填空题答错或空着的词，会自动进入「我的记录」里的错题本。没做过的题目不会出现。口语为练习，不评分、也不保存记录。

---

## 功能概览

- 首页 `/` 四个入口：Academic Writing（`/writing`）、Academic Reading（`/reading`）、Academic Listening 模考（`/listening`）与听写训练（`/dictation`）；右上角「口语题库」进入 Speaking 练习（`/speaking`），「我的记录」进入学生个人入口（`/me`）
- **写作**：仅 Task 1（20 分钟）/ 仅 Task 2（40 分钟）/ 完整测试 60 分钟；左侧题目，右侧答题区
- **阅读**：完整测试 60 分钟（Q1–40），或只考 Passage 1 / 2 / 3（各 20 分钟）；左文右题、底部题号面板、标记复查、文章高亮与笔记
- **听力**：完整测试约为各部分录音时长之和再加 2 分钟检查（约 24–25 分钟听音 + 2 分钟检查；Q1–40），也可只考 Section 1 / 2 / 3 / 4。机考式界面、音量控制、题号面板；考试中录音只播一遍，不可回放或拖动进度。交卷后可回放、可拖动，并查看文本与解析
- **听写训练**：高频答案词与词组的即时听写（`/dictation`），设置页用 4×3 模块表一次点选 Part 1–4（对应听力 Section 1–4）与 6.5 / 7.0–7.5 / 8.0 分档，另可「练习错题」，并另有「近期高频答案词」板块（选择 / 填空）。每轮约 10 题，可重播、当场判断对错，不计分数段；档次只按词和词组难度划分，音频为同一英式发音、正常语速。需有效邀请码会话。词库为独立原创练习库，不会把正式听力套题的答案表导入公共题库。答错的词，以及听力模考里填空 / 完成类题目答错或未作答的词，会按邀请码自动归入「我的记录」中的错题本（选择题不进入）；同一词在听写中累计答对 2 次后标为已掌握。「近期高频答案词」的选择与整句填空暂不写入错题本。旧版类别链接（混合 / 数字 / 姓名 / 名词）会回到 Part 1 · 6.5
- 倒计时、可选教师暂停、5 分钟 / 1 分钟提醒、到点自动提交
- 姓名与**邀请码**必填；没有有效邀请码无法开始或交卷。进入「我的记录」只需校验姓名和已启用的邀请码，**不会占用邀请码使用次数**。
- 阅读或听力交卷后立即显示分数、参考分数与各部分用时，并可点「Review mistakes」查看错题与解析。已交的写作、阅读和听力会出现在 `/me`（该页也有听写训练入口和错题本）：学生只能看到自己交过的答卷，点「查看整卷」会回到原来的机考界面回顾（答案已填入，不可修改或再次交卷）；阅读和听力还可查看标准答案、解析，并用「查看错题」筛选错题；听力回顾可以回放录音（可拖动）并查看文本。阅读做题时留下的黄色高亮也会在只读回顾中按官方题目重新套上（不会直接插入交卷时保存的 HTML 快照）。没做过的套题不会出现任何题目、答案或解析。写作不向学生展示官方分数或评分细则；教师在后台手动写入的写作分数会出现在「我的记录」的皮卡丘图鉴里，未评时显示「待评分」。口语练习不评分、也不保存记录。
- **口语练习**：完整练习为 Part 1 → Part 2（1 分钟准备 + 2 分钟陈述）→ Part 3，也可只练 Part 1 或只练 Part 3（Part 3 需先选定对应的 Part 2 话题）；可随机整套或自选话题；不评分、不给答案。题目依据公开回忆的 2026 年 9–12 月题季整理，并非官方材料。
- 写作内置 6 套原创题目（D 套为表格 + 折线图；E 套为三组饼图；F 套为独立表格）；阅读当前为 Set A（原创练习卷，三篇 + 40 题）；听力当前为 Set A（原创练习卷，仿照剑桥题型：笔记表格、单选、选两项、讲座笔记，四部分 + 40 题 + 原创 TTS 练习音频，不是官方录音）；口语题库见 `prompts/speaking_sept2026.json`
- 本地 JSON 落盘；写作可另同步 Notion（阅读与听力默认只存本地，避免旧数据库缺字段）
- 教师后台 `/admin`（唯一管理员账号登录；答题情况 / 登录用户 / 进入记录 / 邀请码 / 学生记录；详情 / 导出 JSON·CSV / 下载答题 PDF 报告；写作详情可手动填写分数，学生「我的记录」会显示该分数；「学生记录」可预览每位学生的记录主页）
- 健康检查 `/health`（部署探针）

---

## 一、本地运行（教师自测）

```bash
cd ielts-writing-mock
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

或：`./run.sh`

浏览器打开：

- 首页（选科）：http://127.0.0.1:8765/
- 写作：http://127.0.0.1:8765/writing
- 阅读：http://127.0.0.1:8765/reading
- 听力：http://127.0.0.1:8765/listening
- 听写训练：http://127.0.0.1:8765/dictation
- 口语练习：http://127.0.0.1:8765/speaking
- 我的记录：http://127.0.0.1:8765/me
- 健康检查：http://127.0.0.1:8765/health
- 教师后台：http://127.0.0.1:8765/admin

默认端口 **8765**，默认绑定 `0.0.0.0`（可用 `HOST=127.0.0.1` 限制本机）。

用 gunicorn 模拟线上：

```bash
export PORT=8765
gunicorn app:app --bind 0.0.0.0:$PORT
```

本地自测（含阅读判分、邀请码与后台登录）：

```bash
python3 -m unittest discover -s tests -v
```

---

## 二、线上部署（Render 免费 Web Service）

**无需学生安装任何东西**，教师部署一次，把网址发群即可。

### 1. 准备仓库

将本目录推到 GitHub/GitLab（或 Render 直接连本地仓库）。确保包含：`app.py`、`requirements.txt`、`Procfile`、`render.yaml`、`templates/`、`static/`、`prompts/`。

### 2. 在 Render 创建服务

1. 打开 [https://render.com](https://render.com) → **New** → **Web Service**
2. 连接含本项目的仓库；Root Directory 若在子目录则填 `ielts-writing-mock`
3. 设置（也可直接用 Blueprint：`render.yaml`）：

| 项 | 值 |
|---|---|
| Runtime | Python |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120` |
| Plan | Free |
| Health Check Path | `/health` |

4. **Environment** 环境变量（见下表）保存后 Deploy
5. 部署成功后得到类似：`https://ielts-writing-mock-xxxx.onrender.com`
6. 把该链接发给学生（会先进入首页选写作、阅读或听力）；教师用 `https://…/admin` 看卷

> Free 实例闲置会休眠，首次打开可能要等 30–60 秒。正式课前可先自己点开唤醒。

### 3. 环境变量列表

| 变量 | 必填 | 说明 |
|---|---|---|
| `PORT` | 自动 | Render 注入，勿手改 |
| `IELTS_ADMIN_USERNAME` | **生产环境必填** | 唯一教师后台用户名（请自行设置，不要把真实账号写进仓库） |
| `IELTS_ADMIN_PASSWORD` | **生产环境必填**（或改用哈希） | 唯一教师后台密码；**不设则无法登录，没有默认密码** |
| `IELTS_ADMIN_PASSWORD_HASH` | 可选 | 若设置，则用 Werkzeug 密码哈希校验，优先于明文密码 |
| `IELTS_SECRET_KEY` | 强烈建议 | Flask session 密钥；线上务必设成长随机串 |
| `NOTION_TOKEN` | 可选 | Notion Internal Integration Secret（仅写作同步） |
| `NOTION_DATABASE_ID` | 可选 | 答卷数据库 ID（与 Token 同时设置才启用写作同步） |
| `HOST` | 可选 | 仅 `python app.py` 时有效；默认 `0.0.0.0` |

---

## 三、Notion 答卷库（推荐线上写作使用）

Render 免费磁盘**不持久**，重启/重新部署后本地 JSON 可能丢失。配置 Notion 后，每次**写作**交卷会额外写入一行数据库。阅读答卷目前只保存在服务器本地 JSON（以及教师后台导出），以免旧 Notion 库缺少阅读字段导致写入失败。

### 1. 创建 Integration

1. 打开 [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations)
2. **New integration** → 复制 **Internal Integration Secret** → 填到 `NOTION_TOKEN`

### 2. 建数据库并授权

新建一个 **Database（Full page）**，属性名与类型必须如下（英文名，区分大小写）：

| 属性名 | 类型 | 说明 |
|---|---|---|
| **Name** | Title | 页面标题（用考生姓名） |
| **Candidate Name** | Rich text | 考生姓名 |
| **Mode** | Select | 选项建议：`full` / `task1` / `task2` |
| **Prompt Set** | Rich text | 套卷 ID，如 `set-a` |
| **Task 1** | Rich text | Task 1 全文（Notion 单段约 2000 字上限，超长会截断） |
| **Task 2** | Rich text | Task 2 全文（同上） |
| **Task1 Words** | Number | Task 1 词数 |
| **Task2 Words** | Number | Task 2 词数 |
| **Time Used (sec)** | Number | 用时（秒） |
| **Submitted At** | Date | 提交时间（含时区） |
| **Submission ID** | Rich text | 系统 UUID |
| **Auto Submitted** | Checkbox | 是否到点自动交卷 |

然后：数据库右上角 **…** → **Connections** → 勾选你的 Integration。

### 3. 复制 Database ID

打开数据库页面，URL 形如：

`https://www.notion.so/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx?v=…`

中间 32 位十六进制即为 `NOTION_DATABASE_ID`（可带或不带连字符）。

在 Render 填入 `NOTION_TOKEN` + `NOTION_DATABASE_ID` 后重新 Deploy。`/health` 返回 `"notion": true` 即表示已启用。

> 未配置 Notion 时，仍写入服务器 `data/submissions/`；本地自测足够，线上写作请务必配 Notion。

---

## 四、教师后台

- 地址：`/admin`
- **唯一管理员**：通过环境变量 `IELTS_ADMIN_USERNAME` 与 `IELTS_ADMIN_PASSWORD`（或 `IELTS_ADMIN_PASSWORD_HASH`）配置；二者缺一则无法登录。仓库中不含默认账号或密码。
- 登录页需同时输入用户名和密码；错误提示不会区分是用户名还是密码不对。
- 后台五个分区：
  - **答题情况**：原有答卷列表、详情与导出（写作 / 阅读 / 听力）
  - **登录用户**：成功进入模考的学生（姓名、邀请码、首次/最近进入、各科开始与交卷次数，以及答卷链接）
  - **进入记录**：近期开始 / 交卷 / 被拒绝的记录
  - **邀请码**：创建、启用或停用邀请码，查看使用次数；可手填或自动生成，可选备注与次数上限
  - **学生记录**：按邀请码打开该学生的「我的记录」主页预览（画廊与最高三次平均分与学生所见相同；写作总分会出现在列表中，打开「查看整卷」可看到分项评分与评语）
- 没有已启用的邀请码时，学生不能开始模考。请先在后台创建一枚，再发给学生。
- 列表含「科目」列（写作 / 阅读 / 听力）。阅读和听力显示成绩（如 `36/40`）与**参考分数**；写作仍显示 T1 / T2 词数
- 阅读详情为逐题对照（学生作答 / 标准答案 / ✓✗ / 中文解析），仅教师可见；元数据中会列出 Passage 1/2/3 用时（如 `10min0s`，旧答卷若无记录会标明）。「逐题批改」处可下载 PDF 答题报告（含元数据、各篇题材/文章类型/结构类型与用时、依据高亮的扫跳评述、作答与对错、解析）。听力详情同样为逐题对照，并提供录音回放与文本；听力 PDF 含成绩、逐题批改、解析和录音文本。写作详情也可下载含作文原文的 PDF。学生无法访问该教师下载，也不会看到扫跳评述或篇章类型标注。学生在交卷后可通过「我的记录」查看自己的作答，以及阅读 / 听力的标准答案和解析。写作在教师评分后，学生可在记录列表看到总分，并在「查看整卷」中看到分项分数与评语；隐藏的自动评分不会向学生显示。
- 可导出 JSON / CSV（含 `module`、阅读 / 听力分数等列，不影响已有写作行）
- 「模考页」回到首页 `/`

创建第一枚邀请码：用已配置的管理员账号登录 `/admin` → 打开「邀请码」→ 填写或留空自动生成 → 点「创建邀请码」→ 把该码发给学生。

---

## 五、更换题目

- 写作：编辑 `prompts/prompts.json` 后重新部署（或本地重启）。Task 1 支持 `chart` / `table` / `process_steps` / `pie_charts`（三组饼图）。
- 口语题库：`prompts/speaking_sept2026.json`（2026 年 9–12 月公开回忆话题，仅题目与话题卡提示，不含范文）。
- 阅读学生卷：Academic Reading 现有 Set A、Set B、Set C、Set D、Set E 与 Set F，分别为 `prompts/reading_set_a.json`、`prompts/reading_set_b.json`、`prompts/reading_set_c.json`、`prompts/reading_set_d.json`、`prompts/reading_set_e.json` 与 `prompts/reading_set_f.json`（只有文章与题目，不含答案）。Set D 为教师原创 Passage 3 高阶专项练习（三篇独立的 P3 文本，共 42 题）。Set E 与 Set F 均为原创 Academic Reading 练习卷（三篇，各 40 题）。
- 阅读标准答案与解析（仅服务器使用）：Set A 为 `prompts/reading_keys.json`，Set B 为 `prompts/reading_keys_set_b.json`，Set C 为 `prompts/reading_keys_set_c.json`，Set D 为 `prompts/reading_keys_set_d.json`，Set E 为 `prompts/reading_keys_set_e.json`，Set F 为 `prompts/reading_keys_set_f.json`。切勿把这些文件的内容放进学生页面或前端脚本。
- 听力学生卷：Academic Listening 现有 Set A、Set B、Set C 与 Set D，分别为 `prompts/listening_set_a.json`、`prompts/listening_set_b.json`、`prompts/listening_set_c.json` 与 `prompts/listening_set_d.json`（只有题干、选项、笔记表格、平面图和音频文件名，不含答案或录音文本）。四套均为原创练习卷。Set D 为 40 题 Academic Listening 练习，音频为正常语速。
- 听力标准答案、解析与录音文本（仅服务器使用）：Set A 为 `prompts/listening_keys.json`，Set B 为 `prompts/listening_keys_set_b.json`，Set C 为 `prompts/listening_keys_set_c.json`，Set D 为 `prompts/listening_keys_set_d.json`。切勿把这些文件的内容放进学生页面或前端初始配置。
- 听力练习音频：`static/audio/listening_set_a/`、`static/audio/listening_set_b/`、`static/audio/listening_set_c/` 与 `static/audio/listening_set_d/` 下的 `section1.mp3` … `section4.mp3`。考试播放走需登录的 `/api/listening/audio/<section>`。可用 `tools/generate_listening_audio.py --set set-a|set-b|set-c|set-d` 从对应脚本重新生成。Set D 使用正常语速生成；不要对成品 mp3 再做变速。音频为原创 TTS 练习音频，不是剑桥官方录音。
- 听写训练词库：`prompts/dictation_bank.json`（独立原创高频答案词 / 词组，含发音文本、分类、Part 与分数档）。短音频在 `static/audio/dictation/`，播放走需登录的 `/api/dictation/audio/<id>`。可用 `tools/generate_dictation_audio.py` 以英式发音、正常语速（+0%）重新生成；不要把 `edge-tts` 加进 `requirements.txt`，也不要对成品再做变速。学生错题本保存在 `data/dictation_notebook.json`（已 gitignore，按邀请码分户）。
- 听写「近期高频答案词」题库：`prompts/dictation_hf_bank.json`（原创整句，练习同义替换选择与整句填空；优先复用主词库里的高频答案词，不声称来自某套官方真题）。句子音频在 `static/audio/dictation_hf/`（`c001.mp3` / `f001.mp3` 等，与 `d001`–`d216` 分开）。可用 `tools/generate_dictation_audio.py --hf` 生成。该板块暂不写入错题本。
- 阅读篇章教师标注（题材、文章类型、结构类型）：`prompts/passage_meta.json`，按套卷 id（如 `set-a`）组织。新增套卷时在此补充对应条目即可，勿把标注写死在模板里。

---

## 六、主要路由

| 路径 | 说明 |
|---|---|
| `/` | 首页，选择写作、阅读、听力模考或听写训练；右上角进入口语题库与「我的记录」 |
| `/writing` | 学术写作模考（需邀请码后才能开始） |
| `/reading` | 学术阅读模考（需邀请码后才能开始） |
| `/listening` | 学术听力模考（需邀请码后才能开始） |
| `/dictation` | 听力即时听写训练（需已登录的邀请码会话；答案不放进页面初始配置） |
| `/api/dictation/start` | 开始一轮听写（返回题号与音频地址，不含答案；需学生会话）。`mode` 为 `hf-choice` / `hf-gap` 时进入「近期高频答案词」；选择题可另传 `hf_type` 筛选转换形式。选择轮次会带题干与选项，填空轮次会带挖空后的句子，均不含正确答案或录音原文 |
| `/api/dictation/check` | 当场判分（只返回本题结果；需学生会话，且题目须在本轮中）。Part 训练档与错题练习会更新错题本；近期高频答案词的选择 / 填空不写入错题本。选择题提交后会返回转换形式、对应关系和句子原文 |
| `/api/dictation/audio/<id>` | 流式播放听写短音频（需学生会话或教师登录；含 `d` / `c` / `f` 编号） |
| `/speaking` | 口语题库练习：完整 Part 1–3，或单项 Part 1 / Part 3（需邀请码后才能开始） |
| `/me` | 学生个人入口：姓名 + 邀请码登录后查看已交答卷（可回到机考界面回顾，但不能改答案）和听写 / 听力填空错题本（不占用邀请次数） |
| `/me/submission/<id>` | 在原来的机考界面只读回顾已交写作、阅读或听力（答案已填入，不可改）；阅读和听力另通过 `/api/me/submission/<id>` 提供标准答案和解析（听力还含录音文本）。他人或未交卷为 404 |
| `/me/submission/<id>/review` | 同一机考界面，默认筛选阅读或听力错题与未作答 |
| `/api/me/submission/<id>` | 学生本人已交答卷的回顾数据（需学生会话；阅读 / 听力含作答、标准答案、解析；听力还含录音文本） |
| `/me/logout` | 退出学生会话（不影响教师后台登录） |
| `/api/speaking/bank` | 口语题库 JSON（需已通过邀请码的学生会话） |
| `/api/session/start` | 校验姓名与邀请码，记录开始模考并建立学生会话（会计入邀请码使用次数） |
| `/api/prompts` | 写作题目 JSON（需已通过邀请码的学生会话） |
| `/api/submit` | 写作交卷（需有效学生会话或邀请码） |
| `/api/reading/submit` | 阅读交卷（服务器判分，响应含分数与用时，不含标准答案或解析；需有效会话或邀请码） |
| `/api/reading/paper` | 阅读学生卷 JSON（无答案；需已通过邀请码的学生会话） |
| `/api/listening/paper` | 听力学生卷 JSON（无答案、无录音文本；需已通过邀请码的学生会话） |
| `/api/listening/audio/<section>` | 流式播放某部分 mp3（需学生会话或教师登录） |
| `/api/listening/submit` | 听力交卷（服务器判分，响应含分数与用时，不含标准答案、解析或录音文本；需有效会话或邀请码） |
| `/admin/records/<invite_code_id>` | 教师预览指定邀请码的学生「我的记录」主页（需管理员登录） |
| `/admin` | 教师后台 |
| `/admin/submission/<id>/report.pdf` | 教师下载答题 PDF 报告（需已登录） |
| `/health` | 健康检查 |

---

## 七、目录结构

```
ielts-writing-mock/
  app.py
  access.py
  reading_scoring.py
  listening_scoring.py
  dictation.py
  report_pdf.py
  requirements.txt
  Procfile
  render.yaml
  README.md
  run.sh
  prompts/prompts.json
  prompts/reading_set_a.json
  prompts/reading_set_b.json
  prompts/reading_keys.json
  prompts/reading_keys_set_b.json
  prompts/listening_set_a.json
  prompts/listening_set_b.json
  prompts/listening_set_c.json
  prompts/listening_set_d.json
  prompts/listening_keys.json
  prompts/listening_keys_set_b.json
  prompts/listening_keys_set_c.json
  prompts/listening_keys_set_d.json
  tools/generate_listening_audio.py
  tools/listening_script.py
  tools/listening_script_set_b.py
  tools/listening_script_set_c.py
  tools/listening_script_set_d.py
  static/audio/listening_set_a/
  static/audio/listening_set_b/
  static/audio/listening_set_c/
  static/audio/listening_set_d/
  student_portal.py
  tests/test_reading.py
  tests/test_reading_set_b.py
  tests/test_access.py
  tests/test_speaking.py
  tests/test_report.py
  tests/test_student_portal.py
  tests/test_listening.py
  tests/test_listening_set_b.py
  tests/test_listening_set_c.py
  tests/test_listening_set_d.py
  tests/test_dictation.py
  tests/test_dictation_hf.py
  prompts/dictation_hf_bank.json
  static/audio/dictation_hf/
  prompts/speaking_sept2026.json
  templates/
  static/                 # 含 fonts/（Droid Sans Fallback + DejaVu Sans），供 PDF 中英排版
  data/submissions/    # 本地/实例磁盘备份（已 gitignore）
  data/invite_codes.json / users.json / access_log.json  # 邀请码与登录记录（已 gitignore）
```

---

## 说明

- 写作、阅读与听力题目为教学用原创材料，非剑桥官方真题原文。听力音频为原创 TTS 练习音频，不是剑桥官方录音。口语练习题依据考生公开回忆的 2026 年 9–12 月话题整理，同样不是官方材料。
- Notion 写入失败**不会**阻断学生交卷（仍有本地 JSON）；错误记在服务日志。
- 阅读的参考分数按常见学术类阅读正确题数换算，交卷后学生与教师均可看到；单篇模式只记原始分，不换算总分段。听力参考分数按常用学术类听力正确题数表换算（官方换算因卷而异）；单部分模式只记原始分。标准答案和解析仅在该学生已经交过该套题之后，于「我的记录」或错题回顾中显示。阅读回顾会安全地还原做题时的高亮痕迹，但不会把保存的 HTML 快照原样写入页面。
