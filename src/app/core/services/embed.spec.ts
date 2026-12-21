import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { EmbedService, embedCode, embedUrl, withoutEmbed } from './embed';

@Component({ template: '' })
class Blank {}

describe('embed', () => {
  it('maps addresses to and from their embedded form', () => {
    expect(embedUrl('https://a.test/sorting/quick?values=1%2C2&step=3')).toBe(
      'https://a.test/embed/sorting/quick?values=1%2C2&step=3',
    );
    expect(embedUrl('https://a.test/embed/sorting/quick')).toBe(
      'https://a.test/embed/sorting/quick',
    );
    expect(withoutEmbed('/embed/sorting/quick?x=1')).toBe('/sorting/quick?x=1');
    expect(withoutEmbed('/sorting/quick')).toBe('/sorting/quick');
    expect(withoutEmbed('/embedded-things')).toBe('/embedded-things');
  });

  it('writes an iframe with an escaped title', () => {
    const code = embedCode('https://a.test/trees/bst', 'Trees "&" more');
    expect(code).toContain('src="https://a.test/embed/trees/bst"');
    expect(code).toContain('title="Trees &quot;&amp;&quot; more – AlgoVerse"');
    expect(code.startsWith('<iframe')).toBe(true);
  });

  it('knows when the page is embedded', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'embed/x', component: Blank },
          { path: 'x', component: Blank },
        ]),
      ],
    });
    const embed = TestBed.inject(EmbedService);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/x');
    expect(embed.on()).toBe(false);
    await router.navigateByUrl('/embed/x?step=2');
    expect(embed.on()).toBe(true);
  });
});
