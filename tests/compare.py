"""Optional independent renderer for npm run verify. Requires PyMuPDF, Pillow."""
import fitz
from PIL import Image, ImageChops, ImageStat
from pathlib import Path
root=Path('.local')
pdf=fitz.open(root/'synthetic.pdf')
assert len(pdf)==4
for i, page in enumerate(pdf,1):
    bmp=page.get_pixmap()
    rendered=Image.frombytes('RGB',(bmp.width,bmp.height),bmp.samples)
    expected=Image.open(root/f'expected{i}.png').convert('RGB')
    assert expected.size==rendered.size
    assert len(page.get_images())>=3
    # Compare both dark strokes and page metadata, allowing resampling variation.
    for region in ((20,55,bmp.width-20,bmp.height-63),(18,2,bmp.width-18,53),(18,bmp.height-60,bmp.width-18,bmp.height-5)):
        delta=ImageChops.difference(rendered.crop(region),expected.crop(region))
        mae=sum(ImageStat.Stat(delta).mean)/3
        assert mae<12,(i,region,mae)
    print('PDF',i,'OK',rendered.size)
