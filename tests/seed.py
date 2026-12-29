"""Local sample messages for the isolated Harness profile. No model calls."""
from pathlib import Path
from uuid import uuid5, NAMESPACE_URL
import zstandard as zs, time, json
home = Path(__file__).resolve().parents[1] / "checks/home/sessions"
sample = next(home.rglob('session-ccea5d98-*/session.v4.jsonl.zstd'),None)
if sample:
    with sample.open('rb') as f:
        raw = zs.ZstdDecompressor().stream_reader(f,read_across_frames=True).read()
    template = [json.loads(line) for line in raw.splitlines()][:4]
    folder = sample.parent.parent
else:
    cwd=str(Path.home()/'Documents/deepseek-harness/default-workspace')
    folder=home / ('--'+cwd.replace(':','').replace(chr(92),'-').replace('/','-')+'--')
    template=[dict(type="session",version=4,cwd=cwd,isSeeded=False,delegationDepth=0,agentPreset="standard")]
    for k,v in (('permission/preset',dict(preset='workspace-write')),('sandbox/mode',dict(mode='workspace-write')),('approval/policy',dict(policy='ask'))):
        template.append(dict(type=k,data=v,seq=len(template)-1))
now=int(time.time()*1000)
def create(index,title,turns):
    sid="session-"+str(uuid5(NAMESPACE_URL,"urn:mist-demo:"+str(index)))
    start=now-90000-3300000*index
    rows=[dict(template[0],id=sid,createdAt=start)]+[dict(r,time=start+i) for i,r in enumerate(template[1:])]
    def log(kind,d,ms,**kw):
        rows.append(dict(type=kind,seq=len(rows)-1,time=start+ms,data=d,**kw))
    for turn,(user,answer) in enumerate(turns,1):
        ts=(turn-1)*8500+100
        log('turn/start',dict(turn=turn),ts)
        log('user/message',dict(role='user',id=f'u-{turn}',source=dict(kind='user'),content=[dict(type='text',text=user)]),ts+2,surfaceOp='append')
        log('step/start',dict(turn=turn,step=1),ts+15)
        msg=dict(role='assistant',id=f'a-{turn}',source=dict(kind='model',provider='deepseek',model='deepseek-v4-flash'),content=[dict(type='text',text=answer)])
        log('assistant/message',dict(turn=turn,step=1,message=msg,stream=[]),ts+7200,surfaceOp='append')
        log('step/end',dict(turn=turn,step=1),ts+7220)
        log('turn/end',dict(turn=turn,reason=dict(kind='completed')),ts+7221)
    log('session/title',dict(title=title,messageSeqs=[],source=dict(kind='user')),ts+7225)
    path=folder/sid/'session.v4.jsonl.zstd'
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(b''.join(zs.ZstdCompressor().compress((json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n').encode()) for row in rows))
    print(title,sid)
story=('周末想去海边拍照，帮我排个半天的步行路线。','''建议从**白塔码头**出发，沿海堤向西，最后在灯塔看日落。全程约 4 公里，边走边拍正好半天。

| 时间 | 地点 | 适合拍什么 |
| :--- | :--- | :--- |
| 14:30 | 白塔码头 | 渔船、缆绳和海面的倒影 |
| 15:40 | 松林步道 | 透过树梢的侧光 |
| 16:50 | 西岸灯塔 | 日落前的轮廓和长影 |

把最后 **30 分钟** 留给灯塔。退潮时往台阶上站一点，画面里能同时收进礁石和灯光。''')
tech=('怎样把拍摄清单按时间排序？','''用 Python 的 `sorted` 按 **24 小时制** 的时间字符串排序即可。

```python
route = [("16:50", "西岸灯塔"), ("14:30", "白塔码头")]
for moment, place in sorted(route):
    print(moment, place)
```

- 时间补齐两位，例如 `09:05`。
- 跨天行程加上日期，再按时间排序。

更多示例见 [Python 排序指南](https://docs.python.org/zh-cn/3/howto/sorting.html)。''')
create(0,'海岸摄影路线',[story])
create(1,'整理拍摄清单',[story,tech,('如果遇到阴天呢？','保留原路线，把注意力转向**水面纹理**和码头的细节。\n\n> 海面的反光很柔和，试试让天空只占画面上方的三分之一。'),tech,story])
create(2,'旅行笔记',[('你好','你好，今天想去哪里？')])
