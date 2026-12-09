# PVZmusic-engine

把《植物大战僵尸》一代原声音乐「一层层拆开」做成可视化视频的引擎：读取游戏自带的 MO3 音乐文件，逐声道还原出音符事件与分层音轨，再用 HTML Canvas / WebGL 逐帧绘制关卡音序器画面，最后通过 Chrome 截帧、FFmpeg 编码生成 1920×1080 / 30 fps 的视频。

> **本仓库不包含任何游戏原文件、原曲分轨或由原曲扒出的音符数据。** 运行前需要你自己拥有正版游戏，并用仓库里的提取脚本从**你自己的**游戏目录解出所需文件。本项目与游戏的开发商、发行商（PopCap / EA）无关，仅供学习与研究。

## 效果演示（屋顶关 · Graze the Roof）

> **说明**：下方示例视频为全屏水印版（**Heisenberg制作**），**仅供参考学习，禁止商用及二次搬运**。

[![屋顶关示例视频（点击观看完整水印版）](docs/roof_demo_preview.jpg)](https://github.com/1hamburger-CHN/PVZmusic-engine/releases/download/demo/roof_demo_watermarked.mp4)

- 👉 [点击观看 / 下载《屋顶关》完整水印示例视频（1080p，约 35 MB，仅供参考学习）](https://github.com/1hamburger-CHN/PVZmusic-engine/releases/download/demo/roof_demo_watermarked.mp4)
- Release 页面：[demo](https://github.com/1hamburger-CHN/PVZmusic-engine/releases/tag/demo)

## 里面有什么

| 目录 | 内容 |
|---|---|
| `引擎/提取` | 读 `main.pak`（整包 XOR 0xF7）、`resources.xml`、`.reanim` 动画 |
| `引擎/音频` | MO3 → 音符事件、按声道分轨、外部分轨（如 ZomBotany）、DSP、混音（响度对齐到 −14 LUFS） |
| `引擎/分析` | 节拍、小节、循环检测、曲式概览 |
| `引擎/画面` | 逐帧绘制：时间线、乐理标注、各关卡场景（草坪 / 泳池 / 浓雾 / 屋顶 / 温室 / 僵王 / 保龄球） |
| `引擎/出片` | 本地静态服务 + Chrome DevTools Protocol 逐帧截图 + FFmpeg 编码 |
| `引擎/mpt` | libopenmpt（WebAssembly 版）的封装，用来解 MO3 |
| `工具` | 新建一期、出片、总览、自检、乐理拼写检查、乐器报告、平时版声道校验 |
| `<关卡名>/工程文件` | 17 个一代关卡/曲目的配置 `episode.js` 和设计文档，可作示例参考 |
| `知识库` | 曲目资料、场景资料、踩过的坑 |

## 环境

- Windows x64（其他系统未测试）、带显卡
- Node.js 22+（渲染用到内置 WebSocket）
- Google Chrome（或用环境变量 `CHROME_PATH` 指定）
- FFmpeg（在 PATH 里，或用 `FFMPEG_PATH` 指定）
- Python 3.10+（仅部分可选分析脚本需要，依赖 numpy / scipy）
- 字幕字体从 Google Fonts 在线加载，渲染时需要联网

## 准备游戏文件

1. 安装你自己的正版《植物大战僵尸》一代，找到 `main.pak`。
2. 解包到仓库根目录下的 `游戏本体/`：

   ```bash
   node 引擎/提取/pak.mjs <你的游戏目录>/main.pak extract 游戏本体 ".*"
   ```

3. 生成派生数据（图片表、动画 JSON）：

   ```bash
   node 引擎/提取/resources.mjs 游戏本体 游戏本体/_派生/images.json
   node 引擎/提取/reanim.mjs 游戏本体/compiled/reanim 游戏本体/_派生/reanim
   ```

   （`reanim.mjs` 的输入目录按你解包出来的实际位置填，里面是 `.reanim.compiled` 文件。）

`游戏本体/` 已写进 `.gitignore`，不会被提交。

## 出一期

```bash
node 工具/自检.mjs            # 检查环境和游戏文件
node 工具/新一期.mjs 白天      # 以屋顶关为模板新建一期
node 工具/出片.mjs 白天        # 生成音频、逐帧渲染、编码
```

然后按 `<期名>/工程文件/设计与计划.md` 的提纲改 `episode.js`：曲目、分层、场景、字幕、封面、混音。

## 环境变量

| 变量 | 用途 | 默认 |
|---|---|---|
| `CHROME_PATH` | Chrome 可执行文件 | `C:/Program Files/Google/Chrome/Application/chrome.exe` |
| `FFMPEG_PATH` / `FFPROBE_PATH` | FFmpeg / ffprobe | PATH 里的 `ffmpeg` / `ffprobe` |
| `NODE_EXE` | 出片子进程用的 Node | 当前 Node |
| `WORKERS` | 渲染并行 Chrome 进程数 | `8` |
| `PVZ_GAME_DIR` | 部分 Python 脚本找游戏音效的目录 | `游戏本体` |
| `STEMS_ROOT` | 片尾曲示例用的人声分离结果目录 | `stems` |
| `MUSIC_KIT` | ZomBotany 示例用的外部扒谱工具包 | `music-kit` |

## 许可

本仓库自己写的代码和文档用 [MIT](LICENSE) 许可。第三方代码及其许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。游戏名称、角色、音乐和美术的权利归其各自所有者。
