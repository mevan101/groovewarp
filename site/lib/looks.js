// How footage from each period looked. These are plain ffmpeg filters: free, local, and they
// never change what people are wearing.
const grain = (n) => `noise=alls=${n}:allf=t`;
export const LOOKS = {
  silent: ['hue=s=0', 'curves=all=0/0.05 0.25/0.18 0.75/0.85 1/0.95', 'colorbalance=rs=.06:bs=-.08:rm=.05:bm=-.06', 'gblur=sigma=0.7', grain(18), "eq=eval=frame:brightness='0.018*sin(n*2.1)+0.012*sin(n*5.3)'", 'vignette=PI/4'],
  technicolor: ['eq=saturation=1.45:contrast=1.1', 'colorbalance=rs=.05:rm=.07:gm=-.02:bh=-.08', 'gblur=sigma=0.5', grain(8), 'vignette=PI/5'],
  sixties: ['curves=all=0/0.08 0.5/0.52 1/0.94', 'colorbalance=rm=.06:gm=.03:bm=-.09:bs=.04', 'eq=saturation=1.15', 'gblur=sigma=0.5', grain(12), 'vignette=PI/5'],
  seventies: ['curves=all=0/0.09 0.5/0.53 1/0.93', 'colorbalance=rs=.08:rm=.11:gm=.03:bm=-.12:bh=-.14', 'eq=saturation=1.1', 'gblur=sigma=0.7', grain(14), 'vignette=PI/4.5'],
  vhs: ['eq=saturation=1.4:contrast=1.06', 'gblur=sigma=1.5:sigmaV=0.3', 'chromashift=cbh=5:crh=-5', 'rgbashift=rh=2:bh=-2', grain(12), 'drawgrid=w=iw+2:h=4:t=1:c=black@0.16'],
  camcorder: ['eq=saturation=0.92:contrast=1.08:brightness=0.02', 'colorbalance=gm=.03:bm=.04:rs=-.02', 'gblur=sigma=0.9:sigmaV=0.3', 'chromashift=cbh=2:crh=-2', grain(9), 'drawgrid=w=iw+2:h=4:t=1:c=black@0.07'],
  digicam: ['eq=saturation=1.2:contrast=1.15:brightness=0.04', 'colorbalance=bm=.07:bh=.05', 'unsharp=5:5:1.1', grain(7)],
  filtered: ['curves=all=0/0.1 0.5/0.54 1/0.95', 'colorbalance=rh=.07:bs=.07:bh=-.05', 'eq=saturation=1.08', 'vignette=PI/6'],
  clean: ['eq=saturation=1.06:contrast=1.03'],
};
