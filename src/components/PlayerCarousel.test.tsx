// @vitest-environment jsdom
import { MemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PlayerCarousel } from "./PlayerCarousel";


const players = ["one","two","three"].map(id=>({id,name:id,content:<a href={`/player/${id}`}>{id}</a>}));
let reducedMotion = false;
let narrow = true;

function mount(items = players) {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({
    matches: query.includes("reduced-motion") ? reducedMotion : narrow,
    media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
  const result = render(<MemoryRouter><PlayerCarousel entries={items} /></MemoryRouter>);
  const list = screen.getByRole("list", { name: "Players" });
  Object.defineProperty(list, "clientWidth", { configurable: true, value: 340 });
  Object.defineProperty(list, "scrollWidth", { configurable: true, value: 980 });
  vi.spyOn(list, "getBoundingClientRect").mockImplementation(() => ({ left: 0, width: 340 } as DOMRect));
  Array.from(list.children).forEach((item, index) => {
    vi.spyOn(item, "getBoundingClientRect").mockImplementation(() => ({ left: index * 320 - list.scrollLeft, width: 306 } as DOMRect));
  });
  const scrollTo = vi.fn((options: ScrollToOptions) => {
    list.scrollLeft = Math.min(640, Math.max(0, Number(options.left)));
    fireEvent.scroll(list);
  });
  Object.defineProperty(list, "scrollTo", { configurable: true, value: scrollTo });
  fireEvent(window, new Event("resize"));
  return { ...result, list, scrollTo };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  reducedMotion = false;
  narrow = true;
});

it("moves between native scroll targets and updates accessible position and end controls", () => {
  const { list, scrollTo } = mount();
  expect(screen.getByRole("button",{name:"Find player"})).toBeTruthy();
  expect(screen.getByRole("region", { name: "Player passports" }).firstElementChild?.className).toBe("player-carousel-controls");
  const previous = screen.getByRole("button", { name: "Previous player" }) as HTMLButtonElement;
  const next = screen.getByRole("button", { name: "Next player" }) as HTMLButtonElement;
  expect(previous.disabled).toBe(true);
  expect(next.disabled).toBe(false);
  fireEvent.click(next);
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 320, behavior: "smooth" });
  expect(screen.getByRole("status").textContent).toContain("2 / 3");
  expect(previous.disabled).toBe(false);
  fireEvent.click(next);
  expect(screen.getByRole("status").textContent).toContain("3 / 3");
  expect(next.disabled).toBe(true);
  list.scrollLeft = 0;
  fireEvent.scroll(list);
  expect(screen.getByRole("status").textContent).toContain("1 / 3");
});

it("supports list keyboard navigation without intercepting keys on links and honors reduced motion", () => {
  reducedMotion = true;
  const { list, scrollTo } = mount();
  expect(list.tabIndex).toBe(0);
  fireEvent.keyDown(list, { key: "End" });
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 640, behavior: "auto" });
  fireEvent.keyDown(list, { key: "Home" });
  expect(screen.getByRole("status").textContent).toContain("1 / 3");
  fireEvent.keyDown(list, { key: "ArrowRight" });
  expect(screen.getByRole("status").textContent).toContain("2 / 3");
  scrollTo.mockClear();
  fireEvent.keyDown(screen.getAllByRole("link")[0], { key: "ArrowRight" });
  expect(scrollTo).not.toHaveBeenCalled();
});

it("adapts to desktop resize and avoids carousel controls for a single ticket", () => {
  const { list, unmount } = mount();
  narrow = false;
  act(() => window.dispatchEvent(new Event("resize")));
  expect(screen.queryByRole("button", { name: "Next player" })).toBeNull();
  expect(list.tabIndex).toBe(-1);
  unmount();
  narrow = true;
  mount(players.slice(0, 1));
  expect(screen.queryByRole("button", { name: "Next player" })).toBeNull();
  expect(screen.queryByText("Swipe left or right")).toBeNull();
});

it('returns to the first visible passport when search changes the player list',()=>{
  const {list,rerender}=mount();
  fireEvent.click(screen.getByRole('button',{name:'Next player'}));
  expect(screen.getByRole('status').textContent).toContain('2 / 3');
  rerender(<MemoryRouter><PlayerCarousel entries={players.slice(0,1)}/></MemoryRouter>);
  expect(list.scrollLeft).toBe(0);
  expect(screen.queryByRole('button',{name:'Next player'})).toBeNull();
});

it("tracks a partial swipe and lets the soccer-ball control select a passport", () => {
  const {list, scrollTo} = mount();
  list.scrollLeft = 160;
  fireEvent.scroll(list);
  expect(list.parentElement?.style.getPropertyValue("--swipe-progress")).toBe("0.25");
  fireEvent.change(screen.getByRole("slider", {name:"Player position"}), {target:{value:"2"}});
  expect(scrollTo).toHaveBeenCalledWith({left:640, behavior:"smooth"});
  expect(screen.getByRole("status").textContent).toContain("3 / 3");
});

it("finds a jersey by name and jumps to that passport",async()=>{
  const prototype=HTMLDialogElement.prototype;
  const originals=Object.getOwnPropertyDescriptors(prototype);
  Object.defineProperty(prototype,"showModal",{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
  Object.defineProperty(prototype,"close",{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}});
  try {
    const {scrollTo}=mount();
    fireEvent.click(screen.getByRole("button",{name:"Find player"}));
    const input=screen.getByRole("searchbox");
    fireEvent.change(input,{target:{value:"THR"}});
    expect(screen.queryByRole("button",{name:"one"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"three"}));
    await vi.waitFor(()=>expect(scrollTo).toHaveBeenCalledWith({left:640,behavior:"instant"}));
    expect(screen.queryByRole("dialog")).toBeNull();
  } finally {
    for(const key of ["showModal","close"] as const) {
      if(originals[key])Object.defineProperty(prototype,key,originals[key]);
      else Reflect.deleteProperty(prototype,key);
    }
  }
});
