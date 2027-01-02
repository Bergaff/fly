"""Re-use the frozen observer with other recorded senders."""
from playback import playback,setup,CAP,Path,json,sys

SENDERS=(1,3,4,5,9)

if __name__=='__main__':
    g=setup(Path(sys.argv[1]))
    for sender in SENDERS:
        if len(sys.argv)>4 and sender not in map(int,sys.argv[4:]):
            continue
        result=playback(g,Path(sys.argv[2]),64*CAP,(42,),sender)['42']
        with (Path(sys.argv[3])/f'fly{sender}.json').open('x') as out:
            json.dump(result,out,separators=(',',':'))
