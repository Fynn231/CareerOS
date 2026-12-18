// Optional macOS regression test. Only fixed local fixtures supplied by pdf-check.mjs.
#import <Foundation/Foundation.h>
#import <PDFKit/PDFKit.h>
#import <CoreGraphics/CoreGraphics.h>

static NSString *review(NSData *data) {
    PDFDocument *doc = [[PDFDocument alloc] initWithData:data];
    if (!doc || [doc isLocked] || doc.pageCount != 1) return @"unreadable";
    PDFPage *page = [doc pageAtIndex:0];
    CGRect box = [page boundsForBox:kPDFDisplayBoxCropBox];
    if (!page.pageRef || box.size.width != 612 || box.size.height != 792) return @"page-size";
    const int w = 1224, h = 1584;
    CGColorSpaceRef gray = CGColorSpaceCreateDeviceGray();
    CGContextRef ctx = CGBitmapContextCreate(NULL, w, h, 8, w, gray, (CGBitmapInfo)kCGImageAlphaNone);
    CGColorSpaceRelease(gray);
    if (!ctx) return @"unreadable";
    CGContextSetGrayFillColor(ctx, 1, 1);
    CGContextFillRect(ctx, CGRectMake(0,0,w,h));
    CGContextScaleCTM(ctx, 2, 2);
    CGContextDrawPDFPage(ctx, page.pageRef);
    const unsigned char *pixels = CGBitmapContextGetData(ctx);
    int ink = 0;
    BOOL overflow = NO;
    for (int y=0; y<h; y++) for (int x=0; x<w; x++) {
        if (pixels[y*w+x] >= 210) continue;
        if (x<12 || y<12 || x>=w-12 || y>=h-12) overflow = YES;
        ink++;
    }
    CGContextRelease(ctx);
    if (overflow) return @"overflow";
    if (ink < 100) return @"blank";
    NSString *text = [page.string stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    return [text isEqualToString:@"Fictional sandbox - Systems support and SQL"] ? @"ok" : @"mismatch";
}

int main(void) {
    @autoreleasepool {
        NSData *input = [NSFileHandle.fileHandleWithStandardInput readDataToEndOfFile];
        NSDictionary *cases = [NSJSONSerialization JSONObjectWithData:input options:0 error:nil];
        for (NSString *key in @[@"ok", @"overflow", @"mismatch", @"blank"]) {
            NSString *actual = review([[NSData alloc] initWithBase64EncodedString:cases[key] options:0]);
            printf("PDF fixture %s returned %s\n", key.UTF8String, actual.UTF8String);
            if (![key isEqualToString:actual]) return 1;
        }
    }
    return 0;
}
