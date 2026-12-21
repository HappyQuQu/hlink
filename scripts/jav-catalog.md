# 离线番号分流

`{ type: 'javCatalog', values: ['r18'] }` 从 `$HLINK_HOME/jav-catalog.json` 读取离线索引。规则只匹配视频，从文件名提取番号；文件名没有候选时才检查直接父目录。发行番号按完整编号比较，索引里只有前缀和数字。

两个目标应使用同一份规则：JAV 任务放入 `rules`，其他任务放入 `exclude`。人工确认的完整番号可以作为同一规则列表中的附加正则，清理任务沿用相同配置。

```sh
python3 scripts/update-jav-catalog.py --output /path/to/hlink-home/jav-catalog.json
```

脚本拉取 [R18.dev 快照](https://r18.dev/dumps)，只读解析 SQL 导出中的编号字段，不执行 SQL。可定期调用；本周已更新则跳过，下载或解析出错时保留原索引。也可用 `--archive FILE --snapshot YYYY-MM-DD` 导入已下载的快照。

在容器内运行 `reconcile-jav-routing.mjs JAV_CONFIG XX_CONFIG` 可以预览待纠正的链接；加 `--apply` 后才写入。该脚本用于共享源目录、按同一规则互补分流的两个配置；只纠正能够核对源文件 inode 的旧硬链。
