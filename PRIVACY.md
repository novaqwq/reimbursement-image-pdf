# 隐私与第三方依赖

## 处理边界

应用逻辑只向本站读取静态代码、识别模型、字典与 WebAssembly 模块。OCR 在模块 Worker 中运行，原图、像素、识别文本、校对字段、配对、备注和 PDF 不作为请求发送。无第三方字体、远程推理、广告或分析代码。无需申请 API 密钥。站点访问与登录仍由托管平台负责，访问站点本身需要网络。页面的内容安全策略限制脚本、Worker 和连接来源。

原图文件与批次元数据在浏览器 IndexedDB 分开存放。localStorage 仅保存最近的批次标识。数据没有应用层加密，拥有同一浏览器配置文件访问能力的人可能读到资料。浏览器清理、隐私窗口关闭、设备或域名变更、空间不足可能使本机数据不可用。出现本机写入失败提示时请先导出，再清理空间。

建议先检查 PDF 里包含的信息。导出的影像可能保留源文件元数据，下载目录中的原图和 PDF 需另行保管。删除单个批次或清空本机资料不会删除下载文件。不要在公用设备长期留存资料。

## 依赖清单

| 包与版本 | 作用 | 许可 |
| --- | --- | --- |
| pdfmarkdown-ppocrv5-models 1.0.0 | PaddleOCR PP-OCRv5 mobile 检测、文字识别和字典 | Apache-2.0 |
| onnxruntime-web 1.22.0 | 本机 WebAssembly 模型运行时 | MIT |
| pdf-lib 1.17.1 | PDF 页面、图片嵌入与序列化 | MIT |
| @napi-rs/canvas 0.1.80 | 开发环境的合成画布与 PDF 校验 | MIT |
| fake-indexeddb 6.2.4 | 存储单元测试 | Apache-2.0 |

OCR 模型出自 [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)，来自 [ONNX/ORT 导出仓库](https://github.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models) 的 npm 分发包。原始权重、字典均未修改，只在安装时改用短文件名。运行资源按 package-lock.json 固定版本生成。许可证在 dist/vendor 的 PaddleOCR-LICENSE.txt、onnxruntime-LICENSE.txt 和 pdf-lib-LICENSE.txt。ONNX Runtime 的许可副本在 scripts 目录。

## 版本库边界

源码仓库仅包含项目代码、依赖锁、说明和合成测试。模型与运行库由安装脚本还原。请勿提交 .local、node_modules、真实图片、报销文件、浏览器数据、私钥、令牌或环境配置。独立的源码备份包含可直接通过本机静态服务器运行的 dist/vendor。
